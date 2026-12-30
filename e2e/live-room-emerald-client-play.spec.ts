// Emerald's real module in the battle room of Showdown's own client (#248), old and new, in Chromium
// and Firefox: picks made in the game until the battle's log reaches turn 3 with a move of the
// player's in it, and the sentence a player gets where Showdown came over plain http. Which pick the
// log holds is not compared with the key pressed. It needs the dump and the module's outputs beside
// Showdown's local server and client. The times are printed, not asserted.
import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import { clientFlow } from '../scripts/gen5-live-practice-client.ts'
import { challenge } from '../scripts/live-room-view.ts'
import { packedTeams } from '../scripts/live-teams.ts'
import { moveKeys, switchKeys } from '../scripts/wasm-run-choose-keys.ts'
import { KEY_TABLE } from '../src/web/live/keys.ts'
import {
  atEmerald,
  FORMAT,
  leave,
  missingForStack,
  onScene,
  PLAIN_CLIENT,
  PLAIN_FRIEND,
  shoot,
} from './live-room-emerald-client.ts'
import { picture, sizeButton } from './live-room-large-page.ts'
import { frame as gameFrame, HTTP_LINE, note, play, report } from './live-room-emerald-page.ts'
import { chooseFile, PLAIN_HOST, type RoomPage } from './live-room-parent.ts'
import { seen } from './live-room-seen.ts'
import { forfeit, type RoomPlayer } from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'
import { bothWindows, leads, onePc, SHOWDOWN_BUTTONS } from './live-room-windows.ts'
import { DUMP, missingForModule } from './wasm-hook.ts'

const missing = missingForStack()
test.skip(missing !== undefined, missing ?? '')
test.skip(() => missingForModule().length > 0, 'no dump or build outputs')

test.describe.configure({ timeout: 600_000 })

test.use({
  launchOptions: async ({ browserName }, use) => {
    await use(
      browserName === 'firefox'
        ? { firefoxUserPrefs: { 'network.dns.localDomains': PLAIN_HOST } }
        : { args: [`--host-resolver-rules=MAP ${PLAIN_HOST} 127.0.0.1`] },
    )
  },
})

let stack: RoomStack

test.beforeAll(async () => {
  test.setTimeout(600_000)
  stack = await startRoomStack({ emerald: true, alsoClient: [PLAIN_CLIENT] })
})

test.afterAll(async () => {
  await stopRoomStack(stack)
})

/** The menu the game stands at; 0 while it plays. */
const menuNow = ({ game }: RoomPage) =>
  game.locator('html').evaluate(() => {
    const { irvEmeraldLive } = globalThis as unknown as {
      irvEmeraldLive: { progress(): { phase: string; menu?: number } }
    }
    const { phase, menu = 0 } = irvEmeraldLive.progress()
    return phase === 'menu' ? menu : 0
  })

/** One menu's pick by the page's keys, the first move or the next Pokémon after a faint, and the
 * server's answer to it in the battle's log. */
async function pickInGame(player: RoomPlayer, last: number): Promise<number> {
  const { s, room, client, inFrame } = player
  await expect
    .poll(() => menuNow(inFrame), { timeout: 240_000, intervals: [500] })
    .toBeGreaterThan(last)
  const menu = await menuNow(inFrame)
  await play(inFrame, 60)
  const lines = async () => (await clientFlow(client).log(s, room)).length
  const before = await lines()
  const moves = s.locator(`#room-${room} ${SHOWDOWN_BUTTONS[client].moves}`)
  const { keys } =
    (await moves.count()) > 0 ? moveKeys(0) : switchKeys({ row: 1, slot: 1, fromTurn: false })
  for (const entry of keys) {
    if (!('key' in entry)) throw new Error('the page closes a menu by itself')
    const row = KEY_TABLE.find((each) => each.key === entry.key)
    await s.keyboard.press(row?.code ?? entry.key)
    await play(inFrame, entry.gap)
  }
  // Practice Foe has chosen, so the server answers at once.
  await expect.poll(lines, { message: `an answer to menu ${String(menu)}` }).toBeGreaterThan(before)
  return menu
}

/** The press of "Play in Emerald" and the dump's pick in the frame. */
async function playIn({ inFrame, game }: { inFrame: RoomPage; game: RoomPage['game'] }) {
  await inFrame.page.locator('#irv-play').click()
  await expect(game.locator('#room-back')).toBeEnabled({ timeout: 60_000 })
  await chooseFile(inFrame, 'dump.gba', readFileSync(DUMP))
}

for (const client of ['old', 'new'] as const) {
  test(`plays two turns in the room of the ${client} client by picks in the game`, async ({
    browser,
    browserName,
  }) => {
    test.skip(missingForModule().length > 0, 'no dump or build outputs')
    const player = await atEmerald(browser, stack, { client })
    const { s, game, room, inFrame } = player
    await playIn(player)
    await player.pickLead()
    const flow = clientFlow(client)
    const has = async (line: string) =>
      (await flow.log(s, room)).some((each) => each.startsWith(line))
    await expect.poll(() => gameFrame(inFrame), { timeout: 90_000 }).toBeGreaterThan(0)
    await expect.poll(async () => (await seen(player)).focus).toBe('game')
    await onScene(player, 'in play')
    // The larger frame is the default (#268).
    await expect(sizeButton(player)).toHaveText('Smaller')
    await expect.poll(() => picture(player)).toEqual([720, 480])
    await sizeButton(player).click()
    await expect(sizeButton(player)).toHaveText('Larger')
    await onScene(player, "today's size")
    await expect.poll(() => picture(player)).toEqual([480, 320])
    await sizeButton(player).click()
    await expect.poll(() => picture(player)).toEqual([720, 480])
    // A press on the game, which also ends a sentence on its sound.
    await game.locator('#stage').click()

    let menu = 0
    const begun = Date.now()
    while (!(await has('|turn|3'))) {
      menu = await pickInGame(player, menu)
      if (menu === 1) {
        // Half a screen first, so the picks go on at full size.
        for (const [width, height] of [
          [768, 729],
          [1280, 800],
          [1600, 900],
        ] as const) {
          await s.setViewportSize({ width, height })
          await onScene(player, `${String(width)} wide`)
          // The page fits the picture at its next look.
          await s.waitForTimeout(800)
          const at = await game.locator('#screen').boundingBox()
          const size = `${String(at?.width)} x ${String(at?.height)}`
          report(browserName, `${client} client, ${String(width)} wide: the picture is ${size}`)
          await shoot(s, `${client}-4-in-play-${String(width)}`)
        }
      }
    }
    expect(await has('|move|p1a')).toBe(true)
    const took = ((Date.now() - begun) / 1000).toFixed(0)
    report(browserName, `${client} client: two turns in ${took} s, ${String(menu)} menus`)
    expect(player.loads()).toBe(1)
    await forfeit(player)
    await leave(stack, player)
  })

  test(`says in the ${client} client over plain http that Emerald plays without sound`, async ({
    browser,
  }) => {
    test.skip(missingForModule().length > 0, 'no dump or build outputs')
    const at = { you: PLAIN_CLIENT, friend: PLAIN_FRIEND }
    const { tabs, errors } = await onePc({ ...stack, at }, browser, client)
    const { red, blue } = await bothWindows(tabs, undefined, at)
    const team = packedTeams().find((each) => each.format === FORMAT)
    if (team === undefined) throw new Error('no sample team')
    // The old client's form takes the first team in storage, and the start page puts Gen 5's first.
    await challenge({ red, blue, client }, team)
    await leads(client, [red, blue], { format: team.format })
    const game = red.frameLocator('#irv-room iframe')
    const inFrame = { page: red, game, faults: [] }
    await playIn({ inFrame, game })
    await expect(note(inFrame).locator('p')).toHaveText(HTTP_LINE, { timeout: 90_000 })
    await shoot(red, `${client}-5-over-http`)
    await expect(game.locator('#room-sound')).toBeDisabled()
    await clientFlow(client).send(red, '/forfeit', new URL(red.url()).pathname.slice(1))
    expect([...tabs.errors, ...errors]).toEqual([])
    expect(tabs.aborted).toEqual([])
    await tabs.context.close()
  })
}
