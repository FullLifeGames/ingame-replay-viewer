// What the player does around the game in Showdown's battle room (#247): a lower window and back,
// another room and back, Showdown's own view and back. After each the frame stands on the scene and
// its page is the one from before. The run does it once at a menu and once while a turn plays, and
// picks by taps after both.
import { frameFault, goBack, goHome, seen } from '../e2e/live-room-seen.ts'
import type { RoomBattle } from './gen5-room-battle.ts'
import { DESKTOP } from './live-room-browser.ts'
import { waitFor } from './live-room-game.ts'

const LOW = { ...DESKTOP, height: 700 }
const PLACE_MS = 20_000

const windowOf = ({ run, room }: RoomBattle) => ({ s: run.red, room })

/** Waits until the frame stands on the scene; the fault that stays, else none. */
async function placeFault(battle: RoomBattle, when: string): Promise<string[]> {
  let fault: string | undefined
  const stands = async () => {
    fault = frameFault(await seen(windowOf(battle)), true)
    return fault === undefined
  }
  await waitFor('the frame at its place', stands, PLACE_MS).catch(() => undefined)
  return fault === undefined ? [] : [`${when}: the frame is ${fault}`]
}

/** Waits until the frame is out of sight. */
async function goneFault(battle: RoomBattle, when: string): Promise<string[]> {
  const gone = async () => (await seen(windowOf(battle))).frame === undefined
  return waitFor('the frame out of sight', gone, PLACE_MS).then(
    () => [],
    () => [`${when}: the frame still shows`],
  )
}

/** From the game to Showdown's view of the same battle. */
export async function toShowdown(battle: RoomBattle): Promise<void> {
  await battle.game.locator('#room-back').click()
  await waitFor('Showdown’s view', async () => {
    return (await seen(windowOf(battle))).frame === undefined
  })
}

/** From Showdown's view to the game. */
export async function toGame(battle: RoomBattle): Promise<void> {
  await battle.run.red.locator('#irv-play').click()
  await waitFor('the game in the room', async () => {
    return frameFault(await seen(windowOf(battle)), true) === undefined
  })
}

/** Plays the scene; `name` names its pictures. Gives what went wrong, none when all held. */
export async function stress(battle: RoomBattle, name: string): Promise<string[]> {
  const { run } = battle
  const faults: string[] = []
  await run.setSize(run.red, LOW)
  faults.push(...(await placeFault(battle, 'at 700 px')))
  await run.shots.red(`${name}-700`)
  await run.setSize(run.red, DESKTOP)
  faults.push(...(await placeFault(battle, 'at 900 px')))
  await goHome(windowOf(battle))
  faults.push(...(await goneFault(battle, 'in another room')))
  await run.shots.red(`${name}-other-room`)
  await goBack(windowOf(battle))
  faults.push(...(await placeFault(battle, 'back from another room')))
  await toShowdown(battle)
  await run.shots.red(`${name}-showdown`)
  await toGame(battle)
  await run.shots.red(`${name}-back`)
  const loads = run.loads() - battle.before.loads
  if (loads !== 1) faults.push(`the page loaded ${String(loads)} times`)
  return faults
}
