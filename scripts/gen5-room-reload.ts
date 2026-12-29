// The run in Showdown's battle room with a reload (#260, `--reload <turn>`). The run plays up to
// that turn's menu on Showdown's buttons, reloads Red's Showdown tab and presses "Play in Black 2"
// again, which asks for no game file. While Black 2 comes to the turn under its cover, the run reads
// the bar, the cover and the sound, and picks on Showdown's buttons. At the game's next two menus
// both parties are read: it picks in the game with both screens, then on Showdown's buttons with the
// top screen alone. Blue forfeits, and Red closes the game.
import { covered } from '../e2e/live-room-seen.ts'
import { SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import { DOUBLES_FORMAT } from '../src/web/practice/live-names.ts'
import { livePage } from './gen5-live-page.ts'
import { type OpenMenu, pickIn } from './gen5-live-practice-steps.ts'
import { pause } from './gen5-live-waits.ts'
import {
  type Before,
  checkLoads,
  listen,
  nextMenu,
  type RoomBattle,
  seconds,
  startGame,
} from './gen5-room-battle.ts'
import { endBattle } from './gen5-room-end.ts'
import {
  coverTurn,
  type Picked,
  picksOfChoice,
  silentUnder,
  type Verdict,
  verdictOf,
} from './gen5-room-reload-verdict.ts'
import type { RoomCheck } from './gen5-room-report.ts'
import { inGame, pickOf } from './gen5-room-scenes.ts'
import { blueMoves } from './gen5-room-turn.ts'
import { readSamples, type Samples } from './gen5-room-sound.ts'
import { clickPlaces, sendBoth, shownFor } from './gen5-room-top-double.ts'
import { buttonOf, clickShowdown, picksOf } from './gen5-room-top-picks.ts'
import { setView, type View, viewFault } from './gen5-room-views.ts'
import { failedNote, shownText, waitFor } from './live-room-game.ts'
import { saidOf, standing } from './live-room-log.ts'

/** How long the game may take to say that it catches up, and then to stand at the turn. */
const WORDS_MS = 3 * 60_000
const ARRIVE_MS = 10 * 60_000
const LOOK_MS = 1_000
const PLAY = 'Play in Black 2'

const isDouble = ({ run }: RoomBattle) => run.options.format === DOUBLES_FORMAT

/** A move on Showdown's buttons for each of the player's Pokémon in place. */
export async function movesOnShowdown(battle: RoomBattle, open: OpenMenu): Promise<Picked[]> {
  if (isDouble(battle)) return clickPlaces(battle, open)
  const { choice } = pickOf(battle, open, 'move')
  await clickShowdown(battle, buttonOf(battle, choice))
  return picksOfChoice(open.request, choice)
}

/** Sends a Pokémon in on Showdown where the game asks for one. */
async function sendOnShowdown(battle: RoomBattle, open: OpenMenu): Promise<void> {
  if (isDouble(battle)) await sendBoth(battle)
  else await clickShowdown(battle, buttonOf(battle, pickOf(battle, open, 'switch').choice))
}

export const turnOf = ({ ctx }: RoomBattle) => ctx.battle?.turn() ?? 0

/** Plays on Showdown's buttons from the menu `first` to the menu of the turn `turn`. */
async function toTurn(battle: RoomBattle, first: OpenMenu, turn: number): Promise<OpenMenu> {
  let open = first
  while (open.menu !== 'turn' || turnOf(battle) < turn) {
    if (open.menu === 'turn') {
      await movesOnShowdown(battle, open)
      await blueMoves(battle)
    } else await sendOnShowdown(battle, open)
    open = await nextMenu(battle, open)
  }
  return open
}

/** Checks under `name` that the log of `turn` shows the picks. */
async function logged(
  battle: RoomBattle,
  name: RoomCheck,
  { turn, picks }: { turn: number; picks: readonly Picked[] },
): Promise<void> {
  const { report } = battle.run
  const seen: Verdict[] = []
  const saw: string[] = []
  for (const pick of picks) {
    const shown = await shownFor(battle, turn, pick)
    seen.push(standing(pick.made, shown))
    saw.push(`picked ${saidOf(pick.made)}, the log shows ${saidOf(shown)}`)
  }
  const ok = verdictOf(seen)
  const line = `turn ${String(turn)}: ${saw.join('; ')}`
  if (ok === undefined) report.open(name, `no line for the pick in ${line}`)
  else report.check(name, ok, line)
}

/** Reloads Red's Showdown tab at the menu, and presses the button once the client shows its moves
 * again: the game that starts has the battle as the first one held it, for the parties' check. */
async function reload(first: RoomBattle, turn: number): Promise<RoomBattle> {
  const { run, room } = first
  const { red, report } = run
  // A write of the game file that the reload cuts short leaves no file.
  const kept = () => first.game.locator('#room-name').isEnabled()
  await waitFor('the kept game file', kept, WORDS_MS)
  await red.reload()
  const moves = SHOWDOWN_BUTTONS[run.options.client].moves
  await red.locator(moves).first().waitFor({ timeout: WORDS_MS })
  const button = red.locator('#irv-play')
  await button.waitFor({ timeout: WORDS_MS })
  const words = (await button.textContent()) ?? ''
  await run.shots.red('after-reload')
  const after = await startGame(run, room, false)
  if (first.ctx.battle) after.ctx.battle = first.ctx.battle
  const saw = `at turn ${String(turn)} the button says "${words}"; no question for the file`
  report.check('reloadButton', words === PLAY, saw)
  return after
}

/** The turn that the cover names while it lies over the game. */
async function coverNow({ game }: RoomBattle): Promise<number | undefined> {
  if (!(await game.locator('#cover').isVisible())) return undefined
  return coverTurn((await game.locator('#cover-words').textContent()) ?? '')
}

/** Checks the bar's words and the cover's, once both say that the game catches up. */
async function checkWords(battle: RoomBattle, turn: number): Promise<void> {
  const { game, run } = battle
  const bar = () => shownText(game, '#room-where')
  const says = async () => {
    const to = await coverNow(battle)
    return to !== undefined && to >= turn && (await bar()) === run.module.ROOM_SAID.catching
  }
  const ok = await waitFor('the words on the way', says, WORDS_MS).then(
    () => true,
    () => false,
  )
  const saw = `the bar says "${await bar()}", the cover turn ${String(await coverNow(battle))}`
  run.report.check('reloadWords', ok, saw)
}

/** The sound while the cover is up; none where it went during the look. */
async function underCover(battle: RoomBattle): Promise<Samples[] | undefined> {
  const looks = await readSamples(battle.game)
  return (await coverNow(battle)) === undefined ? undefined : looks
}

/** A pick on Showdown's buttons while the game is on its way, which the frame leaves free. */
async function pickOnTheWay(battle: RoomBattle, open: OpenMenu, turn: number): Promise<void> {
  const { run, room, game } = battle
  const under = await covered({ s: run.red, room })
  const going = (await livePage(game).progress())?.going !== undefined
  const picks = await movesOnShowdown(battle, open)
  await blueMoves(battle)
  if (under.length > 0 || !going) {
    const saw = `under the frame: ${under.join(', ') || 'none'}; on the way: ${String(going)}`
    run.report.check('reloadPick', false, saw)
  }
  await logged(battle, 'reloadPick', { turn, picks })
}

/** Whether the game stands at the turn it went to; throws where the page says it failed. */
async function standsThere({ game }: RoomBattle): Promise<boolean> {
  const failed = await failedNote(game)
  if (failed !== undefined) throw new Error(`the page says: ${failed}`)
  const now = await livePage(game).progress()
  return now?.going === undefined && (now?.phase === 'menu' || now?.phase === 'playing')
}

/** Waits until the game stands at the turn, and listens while the cover is up. Gives the turn that
 * the cover named last and the looks at the sound. */
async function arrive(battle: RoomBattle, readings: Samples[][]): Promise<number | undefined> {
  const until = Date.now() + ARRIVE_MS
  let named: number | undefined
  while (!(await standsThere(battle))) {
    if (Date.now() > until) throw new Error('the game did not come to the turn')
    named = (await coverNow(battle)) ?? named
    const looks = await underCover(battle)
    if (looks !== undefined) readings.push(looks)
    await pause(LOOK_MS)
  }
  return named
}

/** The way from the press to the turn: the words, the silence, a pick on Showdown, and the time. */
async function catchUp(battle: RoomBattle, open: OpenMenu, turn: number): Promise<void> {
  const { run, sound } = battle
  await checkWords(battle, turn)
  await run.shots.red('catching-up')
  const readings: Samples[][] = []
  const early = await underCover(battle)
  if (early !== undefined) readings.push(early)
  await pickOnTheWay(battle, open, turn)
  const named = await arrive(battle, readings)
  const took = seconds(battle.pressed)
  await run.shots.red('at-turn')
  const saw = `${took} after the press, at turn ${String(named)}; reloaded at turn ${String(turn)}`
  run.report.check('reloadStands', named !== undefined, saw)
  if (sound.deaf) run.report.open('reloadSilent', 'this machine has no sound device')
  else {
    const { ok, saw: heard } = silentUnder(readings)
    run.report.check('reloadSilent', ok, heard)
  }
  await listen(battle, 'reloadBack')
}

/** The game's next menu of a turn; a Pokémon it asks for on the way is picked in the game, or on
 * Showdown's buttons in the top screen. */
export async function turnMenu(battle: RoomBattle, after: Before, view: View): Promise<OpenMenu> {
  const { run, ctx } = battle
  let open = await nextMenu(battle, after)
  while (open.menu !== 'turn') {
    if (view === 'top') await sendOnShowdown(battle, open)
    else await pickIn(ctx, open, run.module.practicePick(open.request, run.prng))
    open = await nextMenu(battle, open)
  }
  return open
}

/** Takes `view` and notes as a miss a frame that does not stand so. */
async function inView(battle: RoomBattle, view: View): Promise<void> {
  if (view !== 'top') await battle.game.locator('#room-view:has-text("Both screens")').click()
  await setView(battle, view)
  const fault = await viewFault(battle, view)
  if (fault !== undefined) battle.run.report.misses.push(`${view} after the reload: ${fault}`)
}

/** A pick by taps in the game, with both screens. */
async function pickInGame(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { run } = battle
  const option = run.module.practicePick(open.request, run.prng)
  const turn = turnOf(battle)
  await inGame(battle, open, option, true)
  await run.shots.red('picked-in-game')
  await blueMoves(battle)
  await logged(battle, 'reloadGame', { turn, picks: picksOfChoice(open.request, option.choice) })
}

/** A pick on Showdown's buttons with the top screen alone; the game hands out none. */
async function pickInTop(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { run } = battle
  const turn = turnOf(battle)
  const before = await picksOf(battle)
  const picks = await movesOnShowdown(battle, open)
  await run.shots.red('picked-on-showdown')
  await blueMoves(battle)
  await logged(battle, 'reloadTop', { turn, picks })
  const more = (await picksOf(battle)) - before
  if (more !== 0) run.report.check('reloadTop', false, `the game handed out ${String(more)} picks`)
}

/** The two menus after the catch-up, a pick in each view, and the turn after the last one. The
 * request of `rqid` got its pick on the way. */
async function afterTheTurn(battle: RoomBattle, { rqid }: OpenMenu): Promise<void> {
  const { run, ctx } = battle
  const first = await turnMenu(battle, { name: 'the catch-up', rqid }, 'top')
  await run.shots.red('menu-after-1')
  await inView(battle, 'stacked')
  await pickInGame(battle, first)
  const second = await turnMenu(battle, first, 'stacked')
  await run.shots.red('menu-after-2')
  const { checked, same } = ctx.parties
  const saw = `${String(same)} of ${String(checked)} menus`
  run.report.check('reloadParties', checked >= 2 && same === checked, saw)
  await inView(battle, 'top')
  await pickInTop(battle, second)
  await turnMenu(battle, second, 'top')
}

/** The run's part from the first menu `open` of the battle `first` on, with the reload at the
 * menu of the turn `turn`. */
export async function playReload(first: RoomBattle, open: OpenMenu, turn: number): Promise<void> {
  const { run } = first
  const at = await toTurn(first, open, turn)
  const reached = turnOf(first)
  await run.shots.red('before-the-reload')
  checkLoads(first, 'before the reload')
  const after = await reload(first, reached)
  await catchUp(after, at, reached)
  await afterTheTurn(after, at)
  run.report.check('turns', true, `the last turn took ${seconds(after.turn.from)}`)
  checkLoads(after, 'after the last turn')
  const checked = first.ctx.parties.checked + after.ctx.parties.checked
  const same = first.ctx.parties.same + after.ctx.parties.same
  const saw = `${String(same)} of ${String(checked)} menus`
  run.report.check('parties', checked > 0 && same === checked, saw)
  await endBattle(after)
}
