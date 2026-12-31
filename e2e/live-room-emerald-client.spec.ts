// Emerald's button in the battle room of Showdown's own client (#248), old and new, in Chromium and
// Firefox: over the real scene against Practice Foe on the local server, with Emerald's page as the
// page server serves it. The player sees "Play in Emerald" at Team Preview, the frame with
// Showdown's own buttons in reach under it, a sentence where the browser cannot suspend the game,
// and no button in a random battle. No game runs, so these need no dump; the games are in
// live-room-emerald-client-play.spec.ts.
import { expect, test } from '@playwright/test'

import { clientFlow } from '../scripts/gen5-live-practice-client.ts'
import type { RealClient } from '../scripts/gen5-live-practice-driver.ts'
import { needsLine } from '../src/web/addon/room-game.ts'
import { atEmerald, leave, missingForStack, onScene, shoot } from './live-room-emerald-client.ts'
import { covered, goBack, goHome, seen } from './live-room-seen.ts'
import { button, forfeit, type RoomPlayer, TURN_WINDOWS } from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'
import { bothWindows, onePc, SHOWDOWN_BUTTONS } from './live-room-windows.ts'

const missing = missingForStack()
test.skip(missing !== undefined, missing ?? '')

test.describe.configure({ timeout: 600_000 })

let stack: RoomStack

test.beforeAll(async () => {
  test.setTimeout(600_000)
  stack = await startRoomStack({ emerald: true })
})

test.afterAll(async () => {
  await stopRoomStack(stack)
})

interface Rect {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}
interface Found {
  textContent: string
  scrollWidth: number
  clientWidth: number
  scrollHeight: number
  clientHeight: number
  contains(other: unknown): boolean
  getBoundingClientRect(): Rect
}
interface FoundScope {
  document: {
    querySelector(selector: string): Found
    querySelectorAll(selector: string): Iterable<Found>
    elementFromPoint(x: number, y: number): unknown
  }
}

/** Showdown's buttons at `selector` that show, and those a click at their middle would not reach
 * below the frame. */
const buttonsUnder = ({ s }: RoomPlayer, selector: string) =>
  s.evaluate((query) => {
    const { document } = globalThis as unknown as FoundScope
    const foot = document.querySelector('#irv-room').getBoundingClientRect().bottom
    const shown = [...document.querySelectorAll(query)].filter(
      (each) => each.getBoundingClientRect().width > 0,
    )
    const covered = shown.filter((each) => {
      const { left, top, width, height } = each.getBoundingClientRect()
      const at = document.elementFromPoint(left + width / 2, top + height / 2)
      return top < foot - 0.5 || !each.contains(at)
    })
    return { shown: shown.length, covered: covered.map((each) => each.textContent.trim()) }
  }, selector)

/** Each of Showdown's buttons of `selectors` shows below the frame and takes a click. */
async function inReach(player: RoomPlayer, selectors: readonly string[]): Promise<void> {
  for (const selector of selectors) {
    const scoped = `#room-${player.room} ${selector}`
    await expect
      .poll(async () => (await buttonsUnder(player, scoped)).shown, { message: selector })
      .toBeGreaterThan(0)
    await expect
      .poll(async () => (await buttonsUnder(player, scoped)).covered, { message: selector })
      .toEqual([])
    await player.s.locator(scoped).first().click({ trial: true })
  }
}

/** At half a screen the frame stands on the scene and crosses no button of Showdown's. */
async function halfScreen(player: RoomPlayer, message: string): Promise<void> {
  await player.s.setViewportSize({ width: 768, height: 729 })
  await onScene(player, `half a screen ${message}`)
  await expect.poll(() => covered(player), { message }).toEqual([])
}

const LEADS: Record<RealClient, string> = {
  old: '.battle-controls button[name="chooseTeamPreview"]',
  new: '.battle-controls .switchmenu button[data-cmd^="/switch "]',
}

/** The sentence in the button's place: cut nowhere, inside the scene, and over neither the turn
 * number nor an HP bar. */
const sentenceFaults = ({ s, room }: RoomPlayer) =>
  s.evaluate((id) => {
    const { document } = globalThis as unknown as FoundScope
    // Three digits are the widest turn number (#260).
    for (const turn of document.querySelectorAll(`#room-${id} .turn`)) {
      turn.textContent = 'Turn 100'
    }
    const sentence = document.querySelector('#irv-play')
    const box = sentence.getBoundingClientRect()
    const scene = document.querySelector(`#room-${id} .battle`).getBoundingClientRect()
    const marks = [...document.querySelectorAll(`#room-${id} .turn, #room-${id} .statbar`)]
      .map((each) => each.getBoundingClientRect())
      .filter(({ width }) => width > 0)
    const over = marks.filter(
      (mark) =>
        mark.left < box.right &&
        box.left < mark.right &&
        mark.top < box.bottom &&
        box.top < mark.bottom,
    )
    const cut =
      sentence.scrollWidth > sentence.clientWidth + 1 ||
      sentence.scrollHeight > sentence.clientHeight + 1 ||
      box.right > scene.right ||
      box.left < scene.left
    return { marks: marks.length, over: over.length, cut }
  }, room)

for (const client of ['old', 'new'] as const) {
  test(`offers Emerald over the scene and leaves the ${client} client's buttons in reach`, async ({
    browser,
  }) => {
    const player = await atEmerald(browser, stack, { client })
    const { s, game } = player
    await expect(button(player)).toHaveText('Play in Emerald')
    await shoot(s, `${client}-1-button`)
    await button(player).click()
    await expect(game.locator('#room-back')).toBeEnabled({ timeout: 60_000 })
    await expect(game.locator('#room-pick')).toBeVisible()
    await onScene(player, 'at Team Preview')
    await inReach(player, [LEADS[client]])
    await shoot(s, `${client}-2-prompt`)
    await halfScreen(player, 'at Team Preview')

    await player.pickLead()
    for (const [width, height] of [
      [1280, 800],
      [1600, 900],
    ] as const) {
      await s.setViewportSize({ width, height })
      await onScene(player, `${String(width)} x ${String(height)}`)
      const { moves, switches } = SHOWDOWN_BUTTONS[client]
      await inReach(player, [moves, switches])
    }
    await halfScreen(player, 'at turn 1')
    await s.setViewportSize({ width: 1600, height: 900 })

    await goHome(player)
    await expect.poll(async () => (await seen(player)).frame).toBeUndefined()
    await goBack(player)
    await onScene(player, 'back from Home')
    expect(player.loads()).toBe(1)
    await forfeit(player)
    await leave(stack, player)
  })

  // A double's second foe has a bar further left than a single's.
  for (const { format, places } of [
    { format: 'gen9ou', places: [0] },
    { format: 'gen9doublesou', places: [0, 1] },
  ]) {
    test(`shows a sentence in the button's place in the ${client} client without suspension, ${format}`, async ({
      browser,
    }) => {
      const player = await atEmerald(browser, stack, {
        client,
        format,
        places,
        before: 'delete WebAssembly.Suspending',
      })
      const { s } = player
      await expect(button(player)).toHaveText(needsLine('Emerald'))
      await expect(button(player)).toBeDisabled()
      await player.pickLead()
      for (const [width, height] of TURN_WINDOWS) {
        await s.setViewportSize({ width, height })
        // The turn number and every HP bar stand in the scene at turn 1.
        await expect
          .poll(async () => (await sentenceFaults(player)).marks, { timeout: 30_000 })
          .toBeGreaterThanOrEqual(1 + 2 * places.length)
        await expect
          .poll(async () => sentenceFaults(player), { message: `${String(width)} wide` })
          .toMatchObject({ over: 0, cut: false })
        await shoot(s, `${client}-3-needs-suspension-${format}-${String(width)}`)
      }
      await expect(s.locator('#irv-room')).toHaveCount(0)
      expect(player.loads()).toBe(0)
      await forfeit(player)
      await leave(stack, player)
    })
  }

  // Hackmons Cup draws teams that may hold one species twice, and Emerald's page does not play it
  // (../src/web/addon/room-game.ts). Battle Factory has Team Preview and gets the button.
  test(`offers no button in a format Emerald does not play, ${client} client`, async ({
    browser,
  }) => {
    const { tabs, errors } = await onePc(stack, browser, client)
    const { red, blue } = await bothWindows(tabs)
    // The add-on adds its style where it runs: in your window, not in your friend's.
    // Playwright's `hasText` skips the text of a style element, so the page counts them itself.
    const addOn = (window: typeof red) => () =>
      window.evaluate(() => {
        const { document } = globalThis as unknown as {
          document: { querySelectorAll(selector: 'style'): Iterable<{ textContent: string }> }
        }
        return [...document.querySelectorAll('style')].filter((style) =>
          style.textContent.includes('#irv-play'),
        ).length
      })
    await expect.poll(addOn(red)).toBe(1)
    await expect.poll(addOn(blue)).toBe(0)
    const flow = clientFlow(client)
    await flow.send(red, '/challenge Blue, gen9hackmonscup', '')
    // The challenge has to arrive before the answer to it.
    await red.waitForTimeout(3000)
    await flow.send(blue, '/accept Red', '')
    await red.waitForURL(/\/battle-gen9hackmonscup-\d+$/, { timeout: 90_000 })
    await expect(red.locator(flow.controls).first()).toBeVisible({ timeout: 60_000 })
    await red.waitForTimeout(3000)
    await expect(red.locator('#irv-play')).toBeHidden()
    await forfeit({ s: red, room: new URL(red.url()).pathname.slice(1), client })
    expect([...tabs.errors, ...errors]).toEqual([])
    expect(tabs.aborted).toEqual([])
    await tabs.context.close()
  })
}
