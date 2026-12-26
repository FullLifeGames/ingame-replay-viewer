// A turn of the run in Showdown's battle room after Red picked on Showdown (#247, #262): Blue's
// pick, and the time until the game runs the turn. The game's menu still stands open then, so the
// page closes it first; the turn runs once that close has ended.
import { livePage } from './gen5-live-page.ts'
import type { OpenMenu } from './gen5-live-practice-steps.ts'
import { hook } from './gen5-moment-follow.ts'
import type { RoomBattle } from './gen5-room-battle.ts'
import { waitFor } from './live-room-game.ts'

/** How long after the first menu turn 1's pick waits (D13). */
export const THINK_MS = 15_000
/** D13, #262: turn 1 runs this soon after the second pick, where the first pick came late enough.
 * The probe of #262 measured the first menu's close by time alone at 1.5 s in a single and 2.6 s
 * in a double. */
const START_S = 3
const RUNS_MS = 90_000

/** Blue's pick, which starts the turn. */
export async function blueMoves(battle: RoomBattle): Promise<void> {
  await battle.friend.move()
  battle.turn.from = Date.now()
}

/** How many menus the page closed so far, by the mark that ends each close. */
const closes = async ({ game }: RoomBattle) =>
  (await hook(game).runReport()).marks.filter(({ name }) => name === 'reopened').length

/** Waits until the game runs the turn: its menu closed and it plays blocks, or it stands at the
 * next request's menu. `closed` is the count of closes before the turn came. */
async function turnRuns(battle: RoomBattle, rqid: number, closed: number): Promise<number> {
  const from = Date.now()
  const runs = async () => {
    const now = await livePage(battle.game).progress()
    if (now?.phase === 'menu') return now.rqid !== rqid
    return now?.phase === 'playing' && (await closes(battle)) > closed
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
  const closed = await closes(battle)
  await blueMoves(battle)
  const took = await turnRuns(battle, open.rqid, closed)
  await hook(game).uncapped()
  const saw = `turn ${String(turn)} ran ${took.toFixed(1)} s after the second pick`
  run.report.note(saw)
  if (turn === 1) run.report.check('turnStart', took <= START_S, saw)
  await run.shots.red(`${open.name}-plays`)
  return turn
}
