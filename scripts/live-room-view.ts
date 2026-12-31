// Showdown's view around a battle in the run with a real game in the battle room (#247, #248): what
// differs from before the press once the game is closed, and a challenge between the two
// windows by the client's own commands.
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
  /** Blue's team, where it is another than Red's. */
  readonly blueTeam?: PackedTeam | undefined
}

const sidesOf = ({ left, top, width, height }: Box) => [left, top, width, height]

/** What differs between Showdown's view before the press and after the close. */
export function viewFaults(before: Seen, after: Seen): string[] {
  const faults: string[] = []
  if (after.frame !== undefined) faults.push('the frame still shows')
  if (after.larger !== undefined) {
    faults.push(`the column is still ${String(after.larger.width)} px wide`)
  }
  if (after.muted !== before.muted) faults.push("Showdown's sound is not as before")
  const [was, is] = [before.scene, after.scene]
  const same =
    was !== undefined &&
    is !== undefined &&
    sidesOf(was).every((side, at) => Math.abs(side - (sidesOf(is)[at] ?? 0)) <= 1)
  if (!same) faults.push(`the scene was at ${JSON.stringify(was)} and is at ${JSON.stringify(is)}`)
  return faults
}

/** Red challenges Blue with `team` and Blue accepts, both by the client's own commands. The
 * forms of the old client take the first team of a window's storage alone. */
export async function challenge(
  { red, blue, client, blueTeam }: Windows,
  team: PackedTeam,
): Promise<void> {
  const flow = clientFlow(client)
  await flow.send(red, `/utm ${team.team}`, '')
  await flow.send(red, `/challenge Blue, ${team.format}`, '')
  await pause(CHALLENGE_MS)
  await flow.send(blue, `/utm ${(blueTeam ?? team).team}`, '')
  await flow.send(blue, '/accept Red', '')
}

/** A further battle of the two windows, past the room `last`: both pick at Team Preview the members
 * at `places` of the team, the first one by default; gives the new battle's room. */
export async function challengeAgain(
  windows: Windows,
  team: PackedTeam,
  last: string,
  places?: readonly number[],
): Promise<string> {
  const { red, blue, client } = windows
  await challenge(windows, team)
  await leads(client, [red, blue], { format: team.format, last, places })
  return new URL(red.url()).pathname.slice(1)
}
