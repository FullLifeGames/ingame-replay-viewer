// The run with the real Emerald in Showdown's battle room with a reload (#260, `--reload <turn>`),
// as gen5-room-reload.ts plays it with Black 2. The run plays up to that turn's menu on Showdown's
// buttons, reloads Red's Showdown tab and presses "Play in Emerald" again, which asks for no game
// file. While Emerald goes to the turn out of sight, the run reads the status line, the turn in the
// game's place and the sound, and picks on Showdown's buttons. At the game's next two menus both
// parties are read: it picks by the keys, then on Showdown's buttons from Showdown's view. Blue
// forfeits, and Red closes the game.
//
// With `--picked` the player picks on Showdown before the reload and Blue waits, so the run looks
// at the pick's line instead (live-emerald-room-picked.ts, #270).
import type { Protocol } from '@pkmn/protocol'

import { look } from '../e2e/live-emerald-keys.ts'
import { covered } from '../e2e/live-room-seen.ts'
import { SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import { coverTurn } from './gen5-room-reload-verdict.ts'
import { pause } from './gen5-live-waits.ts'
import type * as Picks from './live-emerald-practice-picks.ts'
import type { PageMenu } from './live-emerald-practice-watch.ts'
import { type Battle, checkLoads, nextMenu, pressPlay, shot } from './live-emerald-room-battle.ts'
import {
  figuresOf,
  pickVerdict,
  type SoundStatus,
  soundVerdict,
} from './live-emerald-room-checks.ts'
import { endBattle, LISTEN_MS, SETTLE_MS } from './live-emerald-room-end.ts'
import { listenFor } from './live-emerald-room-game.ts'
import { judgeLine, pickBefore, playPicked, type Standing } from './live-emerald-room-picked.ts'
import { shownAfter, showdownTurn, type TurnsWay } from './live-emerald-room-turns.ts'
import { askedAt } from './live-emerald-room-whole-turns.ts'
import { asksForClick, asksForFile, failedNote, shownText, waitFor } from './live-room-game.ts'
import { shownIn } from './live-room-log.ts'
import { noSampleIn } from './live-room-reload.ts'

const WAIT_MS = 3 * 60_000
const ARRIVE_MS = 10 * 60_000
const LOOK_MS = 250
const PLAY = 'Play in Emerald'

/** A battle with the judge of its parties, which knows both teams from the battle's first menu. */
export type Judged = Battle & {
  readonly judge: ReturnType<typeof Picks.partiesJudge>
  /** What differed at each menu compared so far. */
  readonly compared: string[][]
}

/** A turn's menu, with what it stands for. */
export interface TurnMenu {
  readonly menu: PageMenu
  readonly request: Protocol.Request
  readonly turn: number
}

/** The first menu of the turn `turn` or a later one, from the menu `first` on. The turns before are
 * played on Showdown's buttons, and a forced switch by the keys. */
async function toTurn(
  battle: Judged,
  first: PageMenu,
  turn: number,
  way: TurnsWay,
): Promise<TurnMenu> {
  let menu = first
  for (;;) {
    const { request, turn: now, faults } = await askedAt(battle, menu)
    battle.compared.push(faults)
    const forced = request.requestType !== 'move'
    if (!forced && now >= turn) return { menu, request, turn: now }
    if (forced) await way.key(battle, menu, way.forced)
    else {
      await way.clicks(battle, request)
      await battle.friend.move()
    }
    const next = await nextMenu(battle, false)
    if (next === 'ended') throw new Error(`the battle ended before turn ${String(turn)}`)
    menu = next
  }
}

/** Reloads Red's Showdown tab at the menu, and presses the button once the client shows its moves
 * again, or with a pick `standing` once it has the button. What the run knows of the battle's start
 * goes over to the game that starts. */
async function reload(
  first: Judged,
  turn: number,
  standing: boolean,
): Promise<[after: Judged, pressed: number]> {
  const { run, room, game, friend, party, judge } = first
  const { red, report } = run
  // A write of the game file that the reload cuts short leaves no file.
  await waitFor('the kept game file', () => game.locator('#room-name').isEnabled(), WAIT_MS)
  await red.reload()
  const moves = red.locator(SHOWDOWN_BUTTONS[run.options.client].moves).first()
  // With a pick standing Showdown offers no move, only its Cancel.
  if (!standing) await moves.waitFor({ timeout: WAIT_MS })
  const button = red.locator('#irv-play')
  await button.waitFor({ timeout: WAIT_MS })
  const words = (await button.textContent()) ?? ''
  await shot(run, 'after-reload')
  const pressed = Date.now()
  const after = await pressPlay(run, room)
  const saw = `at turn ${String(turn)} the button says "${words}"`
  report.check('reloadButton', words === PLAY, saw)
  return [{ ...after, friend, party, judge, compared: [] }, pressed]
}

/** The game on its way, or undefined once it stands at the turn; throws where the page says that it
 * failed or asks for the file. */
async function onTheWay({ game, keys }: Battle) {
  const failed = await failedNote(game)
  if (failed !== undefined) throw new Error(`the page says: ${failed}`)
  if (await asksForFile(game)) throw new Error('the page asks for the game file')
  const { progress, status } = await look(keys)
  if (progress.phase === 'waiting') return { going: undefined, written: undefined }
  if (progress.going === undefined) return undefined
  const { audio } = status as unknown as { audio: SoundStatus }
  return { going: progress.going, written: audio.written }
}

/** The turn that stands in the game's place. The sentence that asks for a click for the sound stands
 * before it, and the page's hook tells the turn then. */
async function turnShown(battle: Battle): Promise<number | undefined> {
  const { game } = battle
  if (await asksForClick(game)) return (await onTheWay(battle))?.going
  return coverTurn(await shownText(game, '#room-note'))
}

/** Checks the status line, and the turn in the game's place, once the game is on its way. With a
 * pick `standing` the line says that instead. */
async function checkWords(battle: Battle, turn: number, standing: boolean): Promise<void> {
  const { run, game } = battle
  const line = () => shownText(game, '#status')
  const wanted = standing ? run.picks.heldWords.way : run.picks.catchingWords
  const says = async () => (await line()) === wanted && ((await turnShown(battle)) ?? 0) >= turn
  const ok = await waitFor('the words on the way', says, WAIT_MS).then(
    () => true,
    () => false,
  )
  const place = `the game's place turn ${String(await turnShown(battle))}`
  if (standing) judgeLine(battle, 'pickedWay', { line: await line(), wanted, place, ok })
  else run.report.check('reloadWords', ok, `the line says "${await line()}", ${place}`)
}

/** A pick on Showdown's buttons while the game is on its way, which the frame leaves free. */
async function pickOnTheWay(battle: Judged, at: TurnMenu, way: TurnsWay): Promise<void> {
  const { run, room, friend } = battle
  const under = await covered({ s: run.red, room })
  const going = (await onTheWay(battle)) !== undefined
  const clicked = await way.clicks(battle, at.request)
  await friend.move()
  const free = under.length === 0 && going
  if (!free) {
    const saw = `under the frame: ${under.join(', ') || 'none'}; on the way: ${String(going)}`
    run.report.check('reloadPick', false, saw)
  }
  for (const { made, by } of clicked) {
    const shown = await shownAfter(battle, (lines) => shownIn(lines, at.turn, by))
    const { verdict, saw } = pickVerdict(made, shown)
    if (verdict === 'unseen') run.report.open('reloadPick', saw)
    else run.report.check('reloadPick', verdict === 'found', saw)
  }
}

/** Waits until the game stands at the turn, and gives the turn it went to; `written` gets the
 * samples it had written at each look. */
async function arrive(battle: Battle, written: number[]): Promise<number | undefined> {
  const until = Date.now() + ARRIVE_MS
  let named: number | undefined
  for (;;) {
    const now = await onTheWay(battle)
    if (now === undefined) return named
    if (Date.now() > until) throw new Error('the game did not come to the turn')
    named = now.going ?? named
    if (now.written !== undefined) written.push(now.written)
    await pause(LOOK_MS)
  }
}

/** The sound once the game stands at the turn. */
async function listenAfter({ run, game, keys }: Battle): Promise<void> {
  await game.locator('#stage').click()
  await pause(SETTLE_MS)
  const verdict = soundVerdict(figuresOf(await listenFor(keys, LISTEN_MS)))
  if ('open' in verdict) run.report.open('reloadBack', verdict.open)
  else {
    const { faults } = verdict
    run.report.check('reloadBack', faults.length === 0, faults.join('; ') || 'fine')
  }
}

/** The way from the press to the turn: the words, the silence, a pick on Showdown, and the time. */
async function catchUp(
  battle: Judged,
  at: TurnMenu,
  way: TurnsWay,
  { pressed, standing }: { pressed: number; standing: boolean },
) {
  const { run } = battle
  await checkWords(battle, at.turn, standing)
  await shot(run, 'catching-up')
  const written: number[] = []
  const early = await onTheWay(battle)
  if (early?.written !== undefined) written.push(early.written)
  if (!standing) await pickOnTheWay(battle, at, way)
  const named = (await arrive(battle, written)) ?? early?.going
  const took = ((Date.now() - pressed) / 1000).toFixed(1)
  await shot(run, 'at-turn')
  const saw = `${took} s after the press, at turn ${String(named)}; reloaded at turn ${String(at.turn)}`
  run.report.check('reloadStands', named !== undefined, saw)
  const { ok, saw: heard } = noSampleIn(written)
  run.report.check('reloadSilent', ok, heard)
  await listenAfter(battle)
}

/** The two menus after the catch-up: a pick by the keys, then one on Showdown's buttons. */
async function afterTheTurn(battle: Judged, way: TurnsWay): Promise<void> {
  const { run } = battle
  const menuAfter = async () => {
    const next = await nextMenu(battle, false)
    if (next === 'ended') throw new Error('the battle ended before the picks after the reload')
    return toTurn(battle, next, 1, way)
  }
  const first = await menuAfter()
  await shot(run, 'menu-after-1')
  const found = await way.key(battle, first.menu, way.plan[0] ?? way.forced)
  if (found) run.report.check('reloadGame', true, `turn ${String(first.turn)}`)
  else run.report.open('reloadGame', `no line for the pick in turn ${String(first.turn)}`)
  const second = await menuAfter()
  await shot(run, 'menu-after-2')
  const differing = battle.compared.flat()
  const saw = differing.join('; ') || `${String(battle.compared.length)} menus`
  run.report.check('reloadParties', differing.length === 0 && battle.compared.length >= 2, saw)
  await showdownTurn(battle, second.menu, way)
}

/** The run's part from the first menu `menu` of the battle `first` on, with the reload at the menu
 * of the turn `turn`; with `picked` the player picks on Showdown before it and Blue waits. */
export async function playReload(
  first: Battle,
  menu: PageMenu,
  { turn, picked }: { turn: number; picked: boolean },
  way: TurnsWay,
): Promise<void> {
  const { run } = first
  const judged: Judged = {
    ...first,
    judge: run.picks.partiesJudge(run.options.format),
    compared: [],
  }
  const at = await toTurn(judged, menu, turn, way)
  for (const fault of judged.compared.flat()) run.report.misses.push(`before the reload: ${fault}`)
  await shot(run, 'before-the-reload')
  checkLoads(first)
  const standing: Standing | undefined = picked ? await pickBefore(judged, at, way) : undefined
  const [after, pressed] = await reload(judged, at.turn, picked)
  await catchUp(after, at, way, { pressed, standing: picked })
  if (standing) await playPicked(after, standing)
  await afterTheTurn(after, way)
  checkLoads(after)
  await endBattle(after)
}
