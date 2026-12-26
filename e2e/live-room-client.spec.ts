// Black 2 in the battle room of Showdown's own client (#247), old and new, in Chromium and Firefox:
// the add-on's button and frame over the real scene, against Practice Foe on the local server. The
// add-on is the one the page server hands out, and a drawn picture stands for the game, so the run
// needs no dump. The page's own part of the room is in live-room.spec.ts. With LIVE_ROOM_FRAMES set
// to a folder, the last tests write pictures of the room.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'

import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { pickFile } from './live-room-page.ts'
import { goBack, goHome, seen } from './live-room-seen.ts'
import {
  atPreview,
  button,
  expectClearOfTurn,
  closePopup,
  closeRoom,
  forfeit,
  onScene,
  openPopup,
  playTo,
  popupAbove,
  type RoomPlayer,
  setLayout,
  stackedScreens,
  topOnScene,
  toPanel,
  watchKeys,
} from './live-room-showdown.ts'
import { FRAME_PAGE, type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'

const FRAMES = process.env.LIVE_ROOM_FRAMES
const PLAY = 'Play in Black 2'
const BACK = 'Back to Black 2'
const SHOWDOWNS_VIEW = "Back to Showdown's view"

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

/** Ends the battle, so the next test starts clean, and the player's tab. */
async function leave(player: RoomPlayer): Promise<void> {
  expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
  expect(player.tabs.aborted).toEqual([])
  expect(player.tabs.errors).toEqual([])
  await player.tabs.context.close()
}

/** The button pressed at Team Preview, and the frame's page there. */
async function start(player: RoomPlayer): Promise<void> {
  await button(player).click()
  await expect(player.game.locator('#room-back')).toBeEnabled({ timeout: 60_000 })
}

const focus = async (player: RoomPlayer) => (await seen(player)).focus
const frameOf = async (player: RoomPlayer) => (await seen(player)).frame

/** The game started in the frame: the file, then the lead in Showdown's own buttons. With a game
 * that fails to start, `drawn` is false: its sentence stands there instead. */
async function play(player: RoomPlayer, drawn = true): Promise<void> {
  await pickFile(player.inFrame)
  await player.pickLead()
  const there = player.game.locator(drawn ? '#game canvas' : '#room-note')
  await expect(there).toBeVisible({ timeout: 60_000 })
}

/** The button at Team Preview, the press and the lead. */
async function theFirstPress(player: RoomPlayer): Promise<void> {
  const { game } = player
  await test.step('the button shows at Team Preview, and nothing loads before its press', async () => {
    await expect(button(player)).toBeVisible()
    await expect(button(player)).toHaveText(PLAY)
    expect(player.loads()).toBe(0)
    expect(await frameOf(player)).toBeUndefined()
    expect((await seen(player)).muted).toBe(false)
  })

  await test.step('the press puts the page on the scene, and the lead stays in reach', async () => {
    await start(player)
    await topOnScene(player, 'before the lead')
    await expect(button(player)).toBeHidden()
    await expect.poll(() => focus(player)).toBe('game')
    expect(await seen(player)).toMatchObject({ line: false, muted: true })
    await expect(game.locator('#room-pick')).toBeVisible()
    await play(player)
    await topOnScene(player, 'after the lead')
  })
}

/** The frame follows the scene, wherever Showdown puts it. */
async function theScenesPlace(player: RoomPlayer): Promise<void> {
  const { s } = player
  await test.step('the frame follows the scene through three windows', async () => {
    for (const [width, height] of [
      [1100, 700],
      [900, 600],
      [1600, 900],
    ] as const) {
      await s.setViewportSize({ width, height })
      await topOnScene(player, `${String(width)} x ${String(height)}`)
    }
  })

  await test.step('Home hides the frame, and the battle brings it back', async () => {
    await goHome(player)
    await expect.poll(() => frameOf(player)).toBeUndefined()
    expect(await seen(player)).toMatchObject({ muted: false, line: false })
    await expect(button(player)).toBeHidden()
    expect(await focus(player)).not.toBe('game')
    await goBack(player)
    await topOnScene(player, 'back from Home')
    // The player picks on Showdown, so the top screen takes no key (#257).
    expect(await focus(player)).not.toBe('game')
  })

  await test.step('the frame follows the room into the right panel and back', async () => {
    await toPanel(player, 'right')
    await expect.poll(async () => (await seen(player)).scene?.left ?? 0).toBeGreaterThan(100)
    await topOnScene(player, 'on the right')
    await toPanel(player, 'left')
    await expect.poll(async () => (await seen(player)).scene?.left ?? 99).toBeLessThan(50)
    await topOnScene(player, 'on the left again')
  })

  if (player.client === 'new') {
    await test.step('the frame follows the scene through the layouts', async () => {
      for (const layout of ['scrolling', 'top-and-bottom', 'side-by-side', null]) {
        await setLayout(player, layout)
        await topOnScene(player, layout ?? 'the own choice of the client')
      }
    })
  }
}

/** A popup above the frame, and the keys. */
async function theKeys(player: RoomPlayer): Promise<void> {
  const { s, game } = player
  await test.step('a popup lies above the frame', async () => {
    expect(await popupAbove(player)).toBe(false)
    await openPopup(player)
    await expect.poll(() => popupAbove(player)).toBe(true)
    await closePopup(player)
    await expect.poll(() => popupAbove(player)).toBe(false)
  })

  await test.step('the keys go where the focus is, with both screens', async () => {
    await stackedScreens(player)
    await onScene(player, true, 'both screens')
    await expect.poll(() => focus(player)).toBe('game')
    await game.locator('#game canvas').click()
    await expect.poll(async () => (await seen(player)).line).toBe(true)
    const keys = await watchKeys(player)
    for (const key of ['ArrowRight', 'x', 'Enter', 'Escape']) await s.keyboard.press(key)
    expect(await keys()).toEqual({
      showdown: [],
      game: ['ArrowRight', 'x', 'Enter', 'Escape'],
    })
    await s.locator(`#room-${player.room} .textbox:visible`).last().click()
    await expect.poll(async () => (await seen(player)).line).toBe(false)
    await s.keyboard.type('hi x')
    await s.keyboard.press('Enter')
    await expect(s.locator(`#room-${player.room} .battle-log`).first()).toContainText('hi x')
    expect((await keys()).game).toEqual([])
    // The chat had the keys, so it has them after a visit to Home.
    await goHome(player)
    await expect.poll(() => frameOf(player)).toBeUndefined()
    await goBack(player)
    await onScene(player, true, 'back to the chat')
    await expect.poll(() => focus(player)).toBe('room')
  })
}

/** Between both views, then the end of the battle and of the room. */
async function theSwitchAndTheEnd(player: RoomPlayer): Promise<void> {
  const { s, game } = player
  await test.step("Showdown's view comes and goes at any turn", async () => {
    await playTo(player, '|turn|2')
    await onScene(player, true, 'turn 2')
    await game.getByRole('button', { name: SHOWDOWNS_VIEW }).click()
    await expect(button(player)).toHaveText(BACK)
    await expect(button(player)).toBeVisible()
    expect(await seen(player)).toMatchObject({ frame: undefined, muted: false, line: false })
    expect(await focus(player)).not.toBe('game')
    await button(player).click()
    await onScene(player, true, 'the game again')
    await expect.poll(() => focus(player)).toBe('game')
    expect((await seen(player)).muted).toBe(true)
  })

  await test.step('the frame outlasts the battle and goes with its room', async () => {
    await forfeit(player)
    await s.waitForTimeout(1000)
    await onScene(player, true, 'after the end')
    expect(player.loads()).toBe(1)
    await closeRoom(player)
    await expect(s.locator('#irv-room')).toHaveCount(0)
    await expect(button(player)).toBeHidden()
    expect((await seen(player)).muted).toBe(false)
  })
}

for (const client of ['old', 'new'] as const) {
  test(`plays in the room of the ${client} client from the lead to the closed room`, async ({
    browser,
  }) => {
    const player = await atPreview(browser, stack, client)

    await theFirstPress(player)
    await theScenesPlace(player)
    await theKeys(player)
    await theSwitchAndTheEnd(player)
    await leave(player)
  })

  test(`offers the game up to turn 1 in the ${client} client, and says when it cannot`, async ({
    browser,
  }) => {
    const player = await atPreview(browser, stack, client)
    const { s, tabs, room } = player

    await test.step('a page that does not answer gives a sentence and the way back', async () => {
      await s.route(FRAME_PAGE, (route) => route.abort())
      await button(player).click()
      const words = s.locator('#irv-room .irv-words')
      await expect(words.locator('p')).toHaveText('Opening Black 2.')
      await expect(words).toContainText('does not answer', { timeout: 20_000 })
      await expect(words.getByRole('button', { name: 'Try again' })).toBeVisible()
      await words.getByRole('button', { name: SHOWDOWNS_VIEW }).click()
      await expect(s.locator('#irv-room')).toHaveCount(0)
      await s.unroute(FRAME_PAGE)
    })

    await test.step('the button stays through turn 1 and goes with turn 2', async () => {
      await expect(button(player)).toHaveText(PLAY)
      await player.pickLead()
      await expect(button(player)).toBeVisible()
      await expectClearOfTurn(player)
      await playTo(player, '|turn|2')
      await expect(button(player)).toBeHidden()
    })

    // Scene: the player reloads. The tab may have joined before it had its name, and then it knows
    // no turn: the button shows, the press makes the add-on join again, and our page refuses.
    await test.step('a tab that came late gets the page’s own refusal', async () => {
      await tabs.reload(s)
      await expect(s.locator(`#room-${room} .battle-controls button`).first()).toBeVisible({
        timeout: 60_000,
      })
      await s.waitForTimeout(1500)
      const offered = await button(player).isVisible()
      process.stdout.write(
        `live-room-client: ${client} client, the button after a reload: ${String(offered)}\n`,
      )
      if (!offered) return
      const before = player.loads()
      await start(player)
      await pickFile(player.inFrame)
      await expect(player.game.locator('#room-note')).toContainText(
        'joins a battle at its first turn only',
        { timeout: 60_000 },
      )
      await topOnScene(player, 'after the second join')
      expect(player.loads()).toBe(before + 1)
    })
    await forfeit(player)
    await leave(player)
  })
}

// Scene: the game does not start, so it is over for good. The drawn game cannot play a battle to
// its end, and a failed start brings the same button.
for (const client of ['old', 'new'] as const) {
  test(`closes the game in the ${client} client, and no button returns past turn 1`, async ({
    browser,
  }) => {
    const player = await atPreview(browser, stack, client, { fails: true })
    const { s } = player
    await expect(button(player)).toHaveText(PLAY)
    await start(player)
    await play(player, false)
    await player.game.getByRole('button', { name: 'Close the game' }).click()
    await expect(s.locator('#irv-room')).toHaveCount(0)
    expect((await seen(player)).muted).toBe(false)
    await playTo(player, '|turn|2')
    await expect(button(player)).toBeHidden()
    await forfeit(player)
    await leave(player)
  })
}

// Last, for the eye: the room as the player sees it, with a drawn picture in the game's place.
for (const client of ['old', 'new'] as const) {
  test(`writes the pictures of the ${client} client`, async ({ browser, browserName }) => {
    test.skip(FRAMES === undefined, 'LIVE_ROOM_FRAMES names no folder')
    const folder = FRAMES ?? ''
    mkdirSync(folder, { recursive: true })
    const player = await atPreview(browser, stack, client)
    const { s } = player
    const shoot = (name: string) =>
      s.screenshot({ path: join(folder, `${browserName}-${client}-${name}.png`) })
    await expect(button(player)).toBeVisible()
    await shoot('1-button')
    await start(player)
    await topOnScene(player, 'before the lead')
    await shoot('2-before-the-lead')
    await play(player)
    for (const height of [900, 700]) {
      await s.setViewportSize({ width: 1600, height })
      await topOnScene(player, String(height))
      // The page fits its screens at its next look.
      await s.waitForTimeout(800)
      await shoot(`3-in-play-${String(height)}`)
    }
    await stackedScreens(player)
    for (const height of [900, 700]) {
      await s.setViewportSize({ width: 1600, height })
      await onScene(player, true, `both at ${String(height)}`)
      await s.waitForTimeout(800)
      await shoot(`3-both-${String(height)}`)
    }
    await s.setViewportSize({ width: 1600, height: 900 })
    await player.game.getByRole('button', { name: SHOWDOWNS_VIEW }).click()
    await expect(button(player)).toHaveText(BACK)
    await shoot('4-back-button')
    await forfeit(player)
    await leave(player)
  })
}
