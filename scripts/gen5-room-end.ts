// The end of a battle in the run in Showdown's battle room (#247): Blue forfeits, the game tells the
// end, "Close the game" takes the frame down, and Showdown's view stands as before the press. Then a
// second battle in the same browser, whose press starts the game from the kept file and opens in
// the view and stand that the first battle was left in (#257).
import { seen } from '../e2e/live-room-seen.ts'
import { livePage } from './gen5-live-page.ts'
import { ENDED } from './gen5-live-practice-verdict.ts'
import {
  atFault,
  checkLoads,
  firstMenu,
  type RoomBattle,
  type RoomRun,
  startGame,
} from './gen5-room-battle.ts'
import { type View, viewFault } from './gen5-room-views.ts'
import { endLine, waitFor } from './live-room-game.ts'
import { challengeAgain, viewFaults } from './live-room-view.ts'
import type { PackedTeam } from './live-teams.ts'

const END_MS = 8 * 60_000
const CLOSE = 'Close the game'

/** Blue forfeits at a menu; the game tells the end, and the player closes it. */
export async function endBattle(battle: RoomBattle): Promise<void> {
  await battle.friend.forfeit()
  await closeAtEnd(battle)
}

/** The game tells the end of its battle, and the player closes it. */
export async function closeAtEnd({ run, room, game, before }: RoomBattle): Promise<void> {
  const { red, report, shots } = run
  const phase = async () => (await livePage(game).progress())?.phase === 'ended'
  await waitFor("the battle's end in the game", phase, END_MS)
  const line = await endLine(game)
  report.check('end', ENDED.test(line), `the page says "${line}"`)
  const back = game.locator('#room-back')
  await waitFor(CLOSE, async () => (await back.textContent()) === CLOSE)
  await shots.red('the-end')
  await back.click()
  const gone = async () => (await red.locator('#irv-room').count()) === 0
  await waitFor('the close of the game', gone)
  const faults = viewFaults(before.view, await seen({ s: red, room }))
  report.check('close', faults.length === 0, faults.join('; ') || 'the scene at its place')
  await shots.red('closed')
}

/** What the second battle takes over from the first. */
export interface Left {
  readonly room: string
  readonly view: View
}

/** A second battle up to its first menu: the press starts the game, with no question for the file,
 * and the view is the one the first battle was left in. */
export async function secondBattle(run: RoomRun, team: PackedTeam, left: Left): Promise<void> {
  const room = await challengeAgain(
    { red: run.red, blue: run.blue, client: run.options.client },
    team,
    left.room,
  )
  const battle = await startGame(run, room, false)
  try {
    const { took } = await firstMenu(battle)
    run.report.check('second', true, `its first menu ${took} after the press`)
    const fault = await viewFault(battle, left.view)
    run.report.check('secondView', fault === undefined, fault ?? `it opens ${left.view}`)
    checkLoads(battle, 'at the first menu')
    await run.shots.red('second-battle')
  } catch (error) {
    await atFault(battle)
    throw error
  }
}
