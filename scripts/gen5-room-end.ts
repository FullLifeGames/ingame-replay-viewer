// The end of a battle in the run in Showdown's battle room (#247): Blue forfeits, the game tells the
// end, "Close the game" takes the frame down, and Showdown's view stands as before the press. Then a
// second battle in the same browser, whose press starts the game from the kept file. The second
// challenge goes out as the client's own commands, since the forms are the first battle's.
import { type Seen, seen } from '../e2e/live-room-seen.ts'
import { leads } from '../e2e/live-room-windows.ts'
import type { Box } from '../src/web/addon/room-place.ts'
import { livePage } from './gen5-live-page.ts'
import { clientFlow } from './gen5-live-practice-client.ts'
import { linkLine } from './gen5-live-practice-steps.ts'
import { ENDED } from './gen5-live-practice-verdict.ts'
import { pause } from './gen5-live-waits.ts'
import {
  atFault,
  checkLoads,
  firstMenu,
  type RoomBattle,
  type RoomRun,
  startGame,
} from './gen5-room-battle.ts'
import { waitFor } from './gen5-room-game.ts'
import type { PackedTeam } from './live-teams.ts'

const END_MS = 8 * 60_000
const CLOSE = 'Close the game'
/** Before Blue answers, so that the server holds the challenge. */
const CHALLENGE_MS = 3_000

const sidesOf = ({ left, top, width, height }: Box) => [left, top, width, height]

/** What differs between Showdown's view before the press and after the close. */
export function viewFaults(before: Seen, after: Seen): string[] {
  const faults: string[] = []
  if (after.frame !== undefined) faults.push('the frame still shows')
  if (after.muted !== before.muted) faults.push("Showdown's sound is not as before")
  const [was, is] = [before.scene, after.scene]
  const same =
    was !== undefined &&
    is !== undefined &&
    sidesOf(was).every((side, at) => Math.abs(side - (sidesOf(is)[at] ?? 0)) <= 1)
  if (!same) faults.push(`the scene was at ${JSON.stringify(was)} and is at ${JSON.stringify(is)}`)
  return faults
}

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

/** Red challenges Blue again, and both pick their leads; gives the new battle's room. */
async function challengeAgain(run: RoomRun, team: PackedTeam, last: string): Promise<string> {
  const { red, blue } = run
  const { client } = run.options
  const flow = clientFlow(client)
  await flow.send(red, `/utm ${team.team}`, '')
  await flow.send(red, `/challenge Blue, ${team.format}`, '')
  await pause(CHALLENGE_MS)
  await flow.send(blue, `/utm ${team.team}`, '')
  await flow.send(blue, '/accept Red', '')
  await leads(client, [red, blue], team.format, last)
  return new URL(red.url()).pathname.slice(1)
}

/** A second battle up to its first menu: the press starts the game, with no question for the file. */
export async function secondBattle(run: RoomRun, team: PackedTeam, last: string): Promise<void> {
  const room = await challengeAgain(run, team, last)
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
