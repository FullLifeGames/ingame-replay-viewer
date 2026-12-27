// What the specs of Emerald in Showdown's own client share (#248): the stack with Emerald's page, a
// player at Team Preview of a Gen 9 OU battle, where the frame stands, and the pictures. With
// LIVE_ROOM_FRAMES set to a folder, `shoot` writes what the player sees there; pictures of the game
// stay out of the tracked tree (ADR 0002). The stack needs Showdown's local server and client and
// the module's build outputs.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { type Browser, expect, type Page } from '@playwright/test'

import type { RealClient } from '../scripts/gen5-live-practice-driver.ts'
import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { emeraldFolders, missingEmerald } from '../scripts/live-emerald-files.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { LIVE_FOLDERS } from '../scripts/live-serve.ts'
import { PLAIN_HOST } from './live-room-parent.ts'
import { frameFault, seen } from './live-room-seen.ts'
import { atPreview, type RoomPlayer } from './live-room-showdown.ts'
import { PORTS, type RoomStack } from './live-room-stack.ts'

const FRAMES = process.env.LIVE_ROOM_FRAMES
export const FORMAT = 'gen9ou'
/** Showdown's client under a name that is no secure context over http. */
export const PLAIN_CLIENT = `http://${PLAIN_HOST}:${String(PORTS.client)}`
/** Your friend's window under the same name, as the start page there links it. */
export const PLAIN_FRIEND = `http://${PLAIN_HOST}:${String(PORTS.friend)}`

/** Why these specs cannot run here, or nothing. */
export function missingForStack(): string | undefined {
  if (
    !existsSync(join(CLIENT_PATHS.server, 'dist')) ||
    outputFaults(CLIENT_PATHS.client).length > 0
  )
    return 'no local Showdown server or client: node scripts/live-server.ts --fetch, then node scripts/live-client.ts --fetch'
  if (missingEmerald(emeraldFolders(LIVE_FOLDERS.e2e)).length > 0)
    return 'no build outputs of Emerald, so the page server serves no Emerald page'
  return undefined
}

export async function shoot(page: Page, name: string): Promise<void> {
  if (FRAMES === undefined) return
  mkdirSync(FRAMES, { recursive: true })
  const browser = page.context().browser()?.browserType().name() ?? 'browser'
  await page.screenshot({ path: join(FRAMES, `${browser}-emerald-${name}.png`) })
}

/** A player in a battle at Team Preview, of Gen 9 OU unless `format` and the places of its leads
 * say otherwise; `before` runs in each page before the add-on. */
export const atEmerald = (
  browser: Browser,
  stack: RoomStack,
  {
    client,
    before,
    format = FORMAT,
    places,
  }: { client: RealClient; before?: string; format?: string; places?: readonly number[] },
) =>
  atPreview(browser, stack, client, {
    format,
    ...(places && { places }),
    before: async (context) => {
      if (before !== undefined) await context.addInitScript(before)
    },
  })

export async function leave(stack: RoomStack, player: RoomPlayer): Promise<void> {
  expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
  expect(player.tabs.aborted).toEqual([])
  expect(player.tabs.errors).toEqual([])
  await player.tabs.context.close()
}

/** The frame stands on the scene and 8 px under it. */
export async function onScene(player: RoomPlayer, message: string): Promise<void> {
  await expect
    .poll(async () => frameFault(await seen(player), true, 1) ?? 'on the scene', { message })
    .toBe('on the scene')
}
