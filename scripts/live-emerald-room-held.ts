// The run with the real Emerald in Showdown's battle room that stands at a held knock-out (#265,
// `--held`). Red's Great Tusk knocks out each level-1 foe by the keys, and Blue sends the next one
// in only when the run lets it. At the wait the run holds that the game has played the move, stands
// still and says the wait, and that the line did not say so while the move played; it keeps a
// picture of the room. Then Blue picks, and the next menu shows both parties as Showdown has them.
// At the next such wait the run reloads Red's Showdown tab first: the game has to come to the same
// picture and line, and to go on after Blue's pick. A run that never stands at a knock-out, or never
// reloads, misses those checks. The page's hook holds the game's parties as of its last menu, so the
// run compares them at the menus; the module's runs compare them at the wait (wasm-live-held.ts).
import { Teams } from '@pkmn/sim'

import { look } from '../e2e/live-emerald-keys.ts'
import { PICK_WAITS } from '../src/web/practice/live-said.ts'
import { pause } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'
import type * as Picks from './live-emerald-practice-picks.ts'
import type { PageMenu } from './live-emerald-practice-watch.ts'
import { type Battle, checkLoads, nextMenu, pressPlay, shot } from './live-emerald-room-battle.ts'
import { endBattle } from './live-emerald-room-end.ts'
import { pressKeys, requestAt, SINGLE_TURNS } from './live-emerald-room-turns.ts'
import { askedAt } from './live-emerald-room-whole-turns.ts'
import { requestIn } from './live-room-friend.ts'
import { asksForFile, failedNote, refreshStore, shownText, waitFor } from './live-room-game.ts'
import { gen9Set } from './live-teams-gen9.ts'
import type { PackedTeam } from './live-teams.ts'
import { moveKeys } from './wasm-run-choose-keys.ts'

/** A foe at level 1 that neither moves first nor blocks a move. */
const weak = (species: string, ability: string, move: string) => ({
  ...gen9Set(species, { kit: [ability, '', 'Serious'], spread: [{}, 'Normal'], moves: [move] }),
  level: 1,
})

export const HELD_SETS = [
  weak('Magikarp', 'Swift Swim', 'Splash'),
  weak('Lapras', 'Water Absorb', 'Rest'),
  weak('Tauros', 'Intimidate', 'Rest'),
  weak('Snorlax', 'Immunity', 'Rest'),
  weak('Clefable', 'Unaware', 'Moonlight'),
  weak('Chansey', 'Serene Grace', 'Soft-Boiled'),
]

/** Blue's team in this run. */
export const HELD_FOE: PackedTeam = {
  name: 'Held run',
  format: 'gen9ou',
  team: Teams.pack(HELD_SETS),
}

/** The menus within which a knock-out of the foe has to come. */
const MENUS = 12
/** The frames without a further instruction that the game has to stand once it has played all it
 * holds and the bar says the wait. */
const STILL = 120
/** Without that line, or short of the end, the run takes the game as standing after this many, so
 * that its checks can say what is wrong. A move's animation is one instruction and lasts longer than `STILL`. */
const SILENT = 900
/** The instructions that the game plays at least for a turn with a knock-out: a line, the move, the
 * HP and the faint. */
const KNOCK_OUT = 4
const WAIT_MS = 5 * 60_000
const LOOK_MS = 250
const SAMPLE_MS = 50

/** The instructions the game had played and held, and the status line beside them. */
export interface Sample {
  readonly done: number
  readonly total: number
  readonly line: string
}

/** Holds the line `waits` to the game: it comes only once the game has played all it holds by the
 * end, and the run saw the game play before that. `samples` start before the pick and end at the
 * game's stand. */
export function waitVerdict(samples: readonly Sample[], waits: string) {
  const last = samples.at(-1) ?? { done: 0, total: 0, line: '' }
  const end = last.total
  const start = samples[0]?.done ?? 0
  const said = samples.filter(({ line }) => line === waits)
  const early = said.filter(({ done }) => done < end)
  const played = samples.filter(({ done }) => done > start && done < end).length
  const ok = last.done === end && last.line === waits && early.length === 0 && played > 0
  const saw =
    `the game came to instruction ${String(last.done)} of ${String(end)}, ` +
    `${String(played)} looks while it played; ` +
    `the line said the wait in ${String(said.length)} looks, ${String(early.length)} of them early; ` +
    `at the end "${last.line}"`
  return { ok, saw }
}

/** Whether the log shows a foe fainting after its first `from` lines. */
export const foeFainted = (lines: readonly string[], from: number): boolean =>
  lines.slice(from).some((line) => line.startsWith('|faint|p2a: '))

interface HeldScope {
  irvEmeraldLive: { status(): { done: number; total: number } | undefined }
  irvHeld: Sample[]
  irvHeldTimer?: ReturnType<typeof setInterval>
  document: { querySelector(selector: string): { textContent: string } | null }
}

/** Runs in the frame: notes each change of the instructions played and of the status line. */
function watchLine(every: number): void {
  const scope = globalThis as unknown as HeldScope
  if (scope.irvHeldTimer !== undefined) clearInterval(scope.irvHeldTimer)
  scope.irvHeld = []
  scope.irvHeldTimer = setInterval(() => {
    const { done, total } = scope.irvEmeraldLive.status() ?? { done: 0, total: 0 }
    const line = scope.document.querySelector('#status')?.textContent ?? ''
    const last = scope.irvHeld.at(-1)
    const same = last?.done === done && last.total === total && last.line === line
    if (!same) scope.irvHeld.push({ done, total, line })
  }, every)
}

const samplesIn = ({ game }: Battle): Promise<Sample[]> =>
  game.frame.evaluate(() => (globalThis as unknown as HeldScope).irvHeld)

const blueAsked = async ({ run, room }: Battle): Promise<boolean> =>
  (await run.blue.evaluate(requestIn, room))?.forceSwitch !== undefined

/** After a move: the next menu, or `held` once Blue is asked and Red waits. */
async function heldOrMenu(battle: Battle, last: number): Promise<PageMenu | 'held'> {
  const { run, game, keys, watch, store } = battle
  const until = Date.now() + WAIT_MS
  for (;;) {
    const found = watch.look(await look(keys), Date.now())
    if (found === 'ended') throw new Error('the battle ended before a held knock-out')
    if (found !== undefined && found.number !== last) return found
    const failed = await failedNote(game)
    if (failed !== undefined) throw new Error(`the page says: ${failed}`)
    await refreshStore(game, store)
    const waits = run.picks.storedIn(store).request?.requestType === 'wait'
    if (waits && (await blueAsked(battle))) return 'held'
    if (Date.now() > Math.min(until, run.deadline))
      throw new Error('neither a menu nor a wait came')
    await pause(LOOK_MS)
  }
}

const following = async (battle: Battle): Promise<PageMenu> => {
  const menu = await nextMenu(battle, false)
  if (menu === 'ended') throw new Error('the battle ended before a held knock-out')
  return menu
}

/** Plays from `menu` to a wait on a knock-out of the foe: Red's first move by the keys, and Blue's
 * click. Gives the turn, and the log's length before it. */
async function toHeld(battle: Battle, menu: PageMenu): Promise<{ turn: number; from: number }> {
  let at = menu
  for (let menus = 1; menus <= MENUS; menus += 1) {
    const { request, turn } = await requestAt(battle, at)
    if (request.requestType !== 'move') {
      await SINGLE_TURNS.key(battle, at, SINGLE_TURNS.forced)
      at = await following(battle)
      continue
    }
    const from = (await battle.friend.log()).length
    await battle.game.frame.evaluate(watchLine, SAMPLE_MS)
    const before = await pressKeys(battle, { keys: moveKeys(0) }, 'menu')
    await waitFor('the pick', async () => (await look(battle.keys)).choices.length > before)
    await battle.friend.move()
    const next = await heldOrMenu(battle, at.number)
    if (next !== 'held') at = next
    else if (foeFainted(await battle.friend.log(), from)) return { turn, from }
    else at = await following(battle)
  }
  throw new Error(`no knock-out of the foe in ${String(MENUS)} menus`)
}

/** The instruction the game stands at, and the frame at which a look first found it there. */
export interface Still {
  readonly done: number
  readonly frame: number
}

/** One more look at the game, `now`, with the status line beside it: the new `since`, and whether
 * the game stands by now. */
export function stillAt(since: Still, now: Still & Sample) {
  if (now.done !== since.done) return { since: now, stands: false }
  const need = now.done === now.total && now.line === PICK_WAITS ? STILL : SILENT
  return { since, stands: now.frame - since.frame >= need }
}

/** Waits until the game stands: no further instruction for `STILL` frames with all it holds played
 * and the bar's wait said, or for `SILENT` frames otherwise, and no way to a turn. Gives the instruction it stands at, and
 * whether a menu is open there. */
async function stands({ run, game, keys }: Battle): Promise<{ done: number; menu: boolean }> {
  const until = Date.now() + WAIT_MS
  let since: Still = { done: -1, frame: 0 }
  for (;;) {
    const { progress, status } = await look(keys)
    if (status?.failure !== undefined) throw new Error(`the game failed: ${status.failure}`)
    const arrived = progress.phase !== 'waiting' && progress.going === undefined
    if (status !== undefined && arrived) {
      const look = stillAt(since, { ...status, line: await shownText(game, '#status') })
      if (look.stands) return { done: status.done, menu: progress.phase === 'menu' }
      since = look.since
    }
    if (Date.now() > Math.min(until, run.deadline)) throw new Error('the game did not stand still')
    await pause(LOOK_MS)
  }
}

/** The game's picture, with no sentence over it: a press on the game ends the one on its sound. */
async function picture({ game }: Battle): Promise<Buffer> {
  await game.locator('#stage').click()
  await pause(LOOK_MS * 4)
  return game.locator('#screen').screenshot()
}

/** Blue picks: the next menu opens, the line of the wait is gone and both parties match. */
async function goesOn(battle: Judged, check: 'heldNext' | 'heldReloadNext') {
  const menu = await following(battle)
  const line = await shownText(battle.game, '#status')
  const { faults, turn } = await askedAt(battle, menu)
  const ok = line !== PICK_WAITS && faults.length === 0
  const saw =
    `menu ${String(menu.number)} of turn ${String(turn)}, the line says "${line}", ` +
    (faults.join('; ') || 'both parties match')
  battle.run.report.check(check, ok, saw)
  await shot(battle.run, `${check}-menu`)
  return menu
}

/** A battle with the judge of its parties. */
type Judged = Battle & { readonly judge: ReturnType<typeof Picks.partiesJudge> }

/** The first held knock-out: the game, its line and the picture, then Blue's pick. */
async function firstHeld(battle: Judged, menu: PageMenu): Promise<PageMenu> {
  const { run } = battle
  const { turn, from } = await toHeld(battle, menu)
  const at = await stands(battle)
  const samples = await samplesIn(battle)
  const words = waitVerdict(samples, PICK_WAITS)
  run.report.check('heldWords', words.ok, words.saw)
  const fainted = foeFainted(await battle.friend.log(), from)
  const played = at.done - (samples[0]?.done ?? at.done)
  const saw =
    `turn ${String(turn)}: the log ${fainted ? 'shows' : 'lacks'} the faint, the game played ` +
    `${String(played)} instructions from the pick and stands at instruction ${String(at.done)}, ` +
    (at.menu ? 'at a menu' : 'no menu')
  run.report.check('heldKo', fainted && !at.menu && played >= KNOCK_OUT, saw)
  await shot(run, 'held-ko')
  return goesOn(battle, 'heldNext')
}

/** Reloads Red's Showdown tab at the wait and presses the button again; the battle's new frame. */
async function reload(battle: Judged): Promise<Judged> {
  const { run, room, game, friend, party, judge } = battle
  // A write of the game file that the reload cuts short leaves no file.
  await waitFor('the kept game file', () => game.locator('#room-name').isEnabled(), WAIT_MS)
  await run.red.reload()
  await run.red.locator('#irv-play').waitFor({ timeout: WAIT_MS })
  const after = await pressPlay(run, room)
  await waitFor('the game', async () => (await look(after.keys)).status !== undefined, WAIT_MS)
  if (await asksForFile(after.game)) throw new Error('the page asks for the game file')
  return { ...after, friend, party, judge }
}

/** The second held knock-out, with a reload of the tab before Blue picks. */
async function reloadHeld(battle: Judged, menu: PageMenu): Promise<Battle> {
  const { run } = battle
  const { turn, from } = await toHeld(battle, menu)
  const at = await stands(battle)
  const words = waitVerdict(await samplesIn(battle), PICK_WAITS)
  run.report.check('heldWords', words.ok, words.saw)
  const fainted = foeFainted(await battle.friend.log(), from)
  const before = await picture(battle)
  await shot(run, 'held-before-the-reload')
  checkLoads(battle)
  const after = await reload(battle)
  await stands(after)
  const again = await picture(after)
  await shot(run, 'held-after-the-reload')
  const line = await shownText(after.game, '#status')
  const loads = run.loads() - after.before.loads
  const asked = await blueAsked(after)
  const same = before.equals(again)
  const ok = fainted && !at.menu && asked && loads === 1 && line === PICK_WAITS && same
  const saw =
    `turn ${String(turn)}: ${fainted ? 'a' : 'no'} faint, ${String(loads)} loads after the reload, ` +
    `Blue ${asked ? 'still asked' : 'not asked'}, the line says "${line}", the picture is ` +
    `${same ? 'the same' : 'another one'} (${String(before.length)} and ${String(again.length)} bytes)`
  run.report.check('heldReload', ok, saw)
  log(saw)
  await goesOn(after, 'heldReloadNext')
  return after
}

/** The run's part from the first menu `menu` of the battle on, to its end. */
export async function playHeld(first: Battle, menu: PageMenu): Promise<void> {
  const { run } = first
  const judge = run.picks.partiesJudge(run.options.format, HELD_SETS)
  const judged = { ...first, judge }
  const next = await firstHeld(judged, menu)
  const after = await reloadHeld(judged, next)
  checkLoads(after)
  await endBattle(after)
}
