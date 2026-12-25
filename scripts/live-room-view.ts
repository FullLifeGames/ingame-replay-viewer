// Showdown's view around a battle in the run with a real game in the battle room (#247, #248): what
// differs from before the press once the game is closed, and the next battle of the same two
// windows. Its challenge goes out as the client's own commands, since the forms are the first
// battle's.
import type { Page } from '@playwright/test'

import type { Seen } from '../e2e/live-room-seen.ts'
import { leads } from '../e2e/live-room-windows.ts'
import type { Box } from '../src/web/addon/room-place.ts'
import { clientFlow } from './gen5-live-practice-client.ts'
import type { RealClient } from './gen5-live-practice-driver.ts'
import { pause } from './gen5-live-waits.ts'
import type { PackedTeam } from './live-teams.ts'

/** Before Blue answers, so that the server holds the challenge. */
const CHALLENGE_MS = 3_000

/** The two windows of one PC and their client. */
export interface Windows {
  readonly red: Page
  readonly blue: Page
  readonly client: RealClient
}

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

/** Red challenges Blue again, and both pick their leads; gives the new battle's room. */
export async function challengeAgain(
  { red, blue, client }: Windows,
  team: PackedTeam,
  last: string,
): Promise<string> {
  const flow = clientFlow(client)
  await flow.send(red, `/utm ${team.team}`, '')
  await flow.send(red, `/challenge Blue, ${team.format}`, '')
  await pause(CHALLENGE_MS)
  await flow.send(blue, `/utm ${team.team}`, '')
  await flow.send(blue, '/accept Red', '')
  await leads(client, [red, blue], team.format, last)
  return new URL(red.url()).pathname.slice(1)
}
