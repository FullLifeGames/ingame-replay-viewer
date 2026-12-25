// The end of a battle in the run in Showdown's battle room (#247): Blue forfeits, the game tells the
// end, "Close the game" takes the frame down, and Showdown's view stands as before the press. Then a
// second battle in the same browser, whose press starts the game from the kept file.
import { seen } from '../e2e/live-room-seen.ts'
import { livePage } from './gen5-live-page.ts'
import { linkLine } from './gen5-live-practice-steps.ts'
import { ENDED } from './gen5-live-practice-verdict.ts'
import {
  atFault,
  checkLoads,
  firstMenu,
  type RoomBattle,
  type RoomRun,
  startGame,
} from './gen5-room-battle.ts'
import { waitFor } from './live-room-game.ts'
import { challengeAgain, viewFaults } from './live-room-view.ts'
import type { PackedTeam } from './live-teams.ts'

const END_MS = 8 * 60_000
const CLOSE = 'Close the game'

/** Blue forfeits at a menu; the game tells the end, and the player closes it. */
export async function endBattle({ run, room, game, friend, before }: RoomBattle): Promise<void> {
  const { red, report, shots } = run
  await friend.forfeit()
  const phase = async () => (await livePage(game).progress())?.phase === 'ended'
  await waitFor("the battle's end in the game", phase, END_MS)
  const line = await linkLine(game)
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

/** A second battle up to its first menu: the press starts the game, with no question for the file. */
export async function secondBattle(run: RoomRun, team: PackedTeam, last: string): Promise<void> {
  const room = await challengeAgain(
    { red: run.red, blue: run.blue, client: run.options.client },
    team,
    last,
  )
  const battle = await startGame(run, room, false)
  try {
    const { took } = await firstMenu(battle)
    run.report.check('second', true, `its first menu ${took} after the press`)
    checkLoads(battle, 'at the first menu')
    await run.shots.red('second-battle')
  } catch (error) {
    await atFault(battle)
    throw error
  }
}
