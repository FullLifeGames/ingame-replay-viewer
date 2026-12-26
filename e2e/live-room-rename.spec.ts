// The battle room in Showdown's own client when the room gets another ID, and after a reload (#260):
// the player makes the battle private and public again in the middle of the game, and the frame goes
// on with its page; and a frame that opens at a later turn leaves Showdown's buttons free until the
// page has something to show. The setup is that of live-room-client.spec.ts, with a drawn picture for
// the game.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'

import { clientFlow } from '../scripts/gen5-live-practice-client.ts'
import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { REJOIN_MS } from '../src/web/addon/room-wait.ts'
import { pickFile } from './live-room-page.ts'
import { seen } from './live-room-seen.ts'
import {
  atPreview,
  battleInScene,
  button,
  forfeit,
  IN_SCENE,
  pickMoveInScene,
  playTo,
  type RoomPlayer,
  setLayout,
  topOnScene,
} from './live-room-showdown.ts'
import { FRAME_PAGE, type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'

const STEP = { timeout: 60_000 }

test.skip(
  !existsSync(join(CLIENT_PATHS.server, 'dist')) || outputFaults(CLIENT_PATHS.client).length > 0,
  'no local Showdown server or client: node scripts/live-server.ts --fetch, then node scripts/live-client.ts --fetch',
)

test.describe.configure({ timeout: 300_000 })

let stack: RoomStack

test.beforeAll(async () => {
  test.setTimeout(300_000)
  stack = await startRoomStack()
})

test.afterAll(async () => {
  await stopRoomStack(stack)
})

async function leave(player: RoomPlayer): Promise<void> {
  await forfeit(player)
  expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
  expect(player.tabs.aborted).toEqual([])
  expect(player.tabs.errors).toEqual([])
  await player.tabs.context.close()
}

interface Clients {
  app?: { curRoom?: { id: string } }
  PS?: { room: { id: string } }
}

interface Page {
  irvAddon: { battle(): { room?: string; messages: readonly string[] } | undefined }
}

/** The room and the last turn that the frame's page holds. */
const pageHolds = ({ game }: RoomPlayer) =>
  game.locator('html').evaluate(() => {
    const battle = (globalThis as unknown as Page).irvAddon.battle()
    const turns = [...(battle?.messages.join('\n') ?? '').matchAll(/^\|turn\|(\d+)/gm)]
    return { room: battle?.room, turn: Number(turns.at(-1)?.[1] ?? 0) }
  })

/** Runs in Showdown's page: the ID of the room the client shows. */
function shownRoom(): string | undefined {
  const { app, PS } = globalThis as unknown as Clients
  return app ? app.curRoom?.id : PS?.room.id
}

/** The player in the same battle once `command` gave its room another ID. The old client keeps the
 * old address when it renames a room, so the client says which room it shows. */
async function renamed(player: RoomPlayer, command: string): Promise<RoomPlayer> {
  const { s, room, client } = player
  await clientFlow(client).send(s, command, room)
  const now = () => s.evaluate(shownRoom)
  await expect.poll(now, STEP).not.toBe(room)
  return { ...player, room: (await now()) ?? '' }
}

for (const client of ['old', 'new'] as const) {
  test(`goes on in the ${client} client when the battle becomes private and public again`, async ({
    browser,
  }) => {
    const player = await atPreview(browser, stack, client)
    await button(player).click()
    await expect(player.game.locator('#room-back')).toBeEnabled(STEP)
    await pickFile(player.inFrame)
    await player.pickLead()
    await expect(player.game.locator('#game canvas')).toBeVisible(STEP)
    await playTo(player, '|turn|2')

    const hidden = await renamed(player, '/hideroom')
    expect(hidden.room).toMatch(new RegExp(`^${player.room}-[a-z0-9]+pw$`))
    // Past the time after which the frame of a closed room goes.
    await player.s.waitForTimeout(REJOIN_MS + 2000)
    await topOnScene(hidden, 'in the private room')
    await playTo(hidden, '|turn|3')
    await expect.poll(() => pageHolds(hidden), STEP).toEqual({ room: hidden.room, turn: 3 })

    const shown = await renamed(hidden, '/publicroom')
    expect(shown.room).toBe(player.room)
    await playTo(shown, '|turn|4')
    await expect.poll(() => pageHolds(shown), STEP).toEqual({ room: shown.room, turn: 4 })
    await topOnScene(shown, 'in the public room again')
    expect(player.loads()).toBe(1)
    await leave(shown)
  })
}

// Scene: the player reloads in a low window at turn 2 and presses the button. The page takes its
// time, and the player picks a move on Showdown's buttons meanwhile.
test('leaves the move buttons in the scene free at a later turn', async ({ browser }) => {
  const [way] = IN_SCENE
  const player = await atPreview(browser, stack, 'new')
  const { s, tabs, room } = player
  await player.pickLead()
  await playTo(player, '|turn|2')
  await tabs.reload(s)
  await expect(s.locator(`#room-${room} .battle-controls button`).first()).toBeVisible(STEP)
  await s.setViewportSize(way.size)
  await setLayout(player, way.layout)
  await expect(battleInScene(player)).toBeVisible(STEP)

  let answer: () => void = () => undefined
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  await s.route(FRAME_PAGE, async (route) => {
    await held
    await route.fallback()
  })
  await button(player).click()
  await expect(button(player)).toHaveText('Back to Black 2')
  expect((await seen(player)).frame).toBeUndefined()
  await pickMoveInScene(player)
  answer()
  await expect(player.game.locator('#room-pick')).toBeVisible(STEP)
  await expect.poll(async () => (await seen(player)).frame).toBeDefined()
  await s.unroute(FRAME_PAGE)
  await leave(player)
})
