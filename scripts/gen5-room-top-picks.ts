// A pick in the top screen's view of the run in Showdown's battle room (#257): a click among
// Showdown's own buttons with the frame in sight, the line that the click brings, and the turn that
// follows at the game's own pace, timed from the second pick. The pick is read in the server's log
// through Blue's window, and the game hands out none.
import { SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import { livePage } from './gen5-live-page.ts'
import type { OpenMenu } from './gen5-live-practice-steps.ts'
import type { RoomBattle } from './gen5-room-battle.ts'
import type { Option } from './gen5-room-picks.ts'
import type { RoomCheck } from './gen5-room-report.ts'
import { blueMoves, checkPick, lineOf, shownOf } from './gen5-room-scenes.ts'
import { hook } from './gen5-moment-follow.ts'
import { lineAbove, waitFor } from './live-room-game.ts'
import { madeOf } from './live-room-log.ts'

const CLICK_MS = 90_000
/** D13: turn 1 runs this soon after the second pick, where the first pick came late enough. */
const START_S = 3
const RUNS_MS = 90_000
const LINE_MS = 30_000

export const picksOf = async ({ game }: RoomBattle) => (await livePage(game).choices()).length

/** Clicks Showdown's own button at `selector`; the mouse leaves it, whose info box would lie over
 * the game at the next menu. */
export async function clickShowdown({ run }: RoomBattle, selector: string): Promise<void> {
  await run.red.locator(selector).first().click({ timeout: CLICK_MS })
  await run.red.mouse.move(2, 2)
}

/** The selector of Showdown's button for `choice` (`move 2`, `switch 3`). */
export function buttonOf({ run }: RoomBattle, choice: string): string {
  const [kind, place] = choice.split(' ')
  const buttons = SHOWDOWN_BUTTONS[run.options.client]
  return kind === 'move' ? buttons.move(Number(place)) : buttons.switch(Number(place))
}

/** Checks that the line above the game reads `line`, under `name`. */
export async function checkLine(battle: RoomBattle, name: RoomCheck, line: string): Promise<void> {
  const got = await lineOf(battle, line)
  if (got !== line) battle.run.report.check(name, false, `the line reads "${got}", not "${line}"`)
}

/** Checks under `name` that the bar says where to pick in the words `line`, and that no line of
 * live play stands above the game, which would hide it. */
export async function checkWhere(battle: RoomBattle, name: RoomCheck, line: string): Promise<void> {
  const { game } = battle
  const read = async () => (await game.locator('#room-where').textContent()) ?? ''
  const asks = async () => (await read()) === line && (await lineAbove(game)) === ''
  await waitFor('the line that asks', asks, LINE_MS).catch(async () => {
    const saw = `the bar says "${await read()}", above it "${await lineAbove(game)}"`
    battle.run.report.check(name, false, `${saw}, not "${line}"`)
  })
}

/** Waits until the game runs the turn: it plays blocks, or stands at the next request's menu. */
async function turnRuns({ game }: RoomBattle, rqid: number): Promise<number> {
  const from = Date.now()
  const runs = async () => {
    const now = await livePage(game).progress()
    if (now?.phase === 'menu') return now.rqid !== rqid
    return now?.phase === 'playing' && now.pressing !== true
  }
  await waitFor('the turn in the game', runs, RUNS_MS)
  return (Date.now() - from) / 1000
}

/** Blue's pick after Red's, and the turn that starts: its time is a note, and at turn 1 a check.
 * The game plays at its own pace meanwhile. Gives the log's turn. */
export async function playTurn(battle: RoomBattle, open: OpenMenu): Promise<number> {
  const { run, game, ctx } = battle
  const turn = ctx.battle?.turn() ?? 0
  await hook(game).uncapped(false)
  await blueMoves(battle)
  const took = await turnRuns(battle, open.rqid)
  await hook(game).uncapped()
  const saw = `turn ${String(turn)} ran ${took.toFixed(1)} s after the second pick`
  run.report.note(saw)
  if (turn === 1) run.report.check('topStart', took <= START_S, saw)
  await run.shots.red(`${open.name}-plays`)
  return turn
}

/** Red's pick `option` among Showdown's buttons, checked under `name`: the lines before and after,
 * the log, and no pick of the game. False when the log could not show it. */
export async function pickOnShowdown(
  battle: RoomBattle,
  open: OpenMenu,
  option: Option,
  name: RoomCheck,
): Promise<boolean> {
  const { run } = battle
  await checkWhere(battle, name, run.module.ROOM_SAID.turnBelow)
  const before = await picksOf(battle)
  await clickShowdown(battle, buttonOf(battle, option.choice))
  await checkLine(battle, name, run.module.ROOM_SAID.ownBelow)
  await run.shots.red(`${open.name}-picked-on-showdown`)
  return judged(battle, open, { option, name, before })
}

/** The turn after Red's pick: the log's line for it, and no pick of the game in between. */
export async function judged(
  battle: RoomBattle,
  open: OpenMenu,
  { option, name, before }: { option: Option; name: RoomCheck; before: number },
): Promise<boolean> {
  const turn = await playTurn(battle, open)
  const shown = await shownOf(battle, open, turn)
  const seen = checkPick(battle, [name], madeOf(open.request, option.choice), shown)
  const more = (await picksOf(battle)) - before
  if (more !== 0) battle.run.report.check(name, false, `the game handed out ${String(more)} picks`)
  return seen
}
