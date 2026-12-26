// EmulatorJS's bar on the Gen 5 page (#230), with EmulatorJS's own page scripts and no dump: the
// core's download never answers, so the player stands without a game, and the spec reports the
// game's start itself, with the canvas where EmulatorJS puts it. In live play a move or a click on
// the lower screen reaches the canvas and brings up no bar; a replay keeps its bar.
import { expect, type Page, test } from '@playwright/test'

import { pickDump } from './gen5-fake-core.ts'
import { noCover } from './live-room-page.ts'
import {
  battleTo,
  closeLiveStack,
  GEN5,
  gen5Tab,
  type LiveStack,
  receive,
  showdownTab,
  startLiveStack,
  VITE_SOCKET,
} from './live-gen5-tabs.ts'
import { openTabs, type Tabs } from './live-tabs.ts'

/** The bar is closed while it carries this class. */
const CLOSED = /ejs_menu_bar_hidden/

interface BarButton {
  style: { display: string }
}

/** A player as far as the spec touches it; the e2e compiles without the DOM types. */
interface Player {
  EJS_emulator: {
    textElem?: { remove(): void }
    game: { classList: { replace(from: string, to: string): void }; appendChild(c: unknown): void }
    canvas: { addEventListener(type: string, listener: () => void): void }
    handleResize(): void
    started: boolean
    menu: { open(): void; close(): void }
    callEvent(name: string): void
    pause(dontUpdate?: boolean): void
    elements: {
      menu: { classList: { contains(name: string): boolean } }
      bottomBar: Record<string, (BarButton | BarButton[])[]>
    }
  }
  pressed: number
}

let stack: LiveStack
let tabs: Tabs

test.describe.configure({ timeout: 120_000 })
test.use({ viewport: { width: 1280, height: 1000 } })

test.beforeAll(async () => {
  stack = await startLiveStack()
})

test.afterAll(async () => {
  await closeLiveStack(stack)
})

/** The core never comes, and EmulatorJS's look for a newer version stays on the machine. */
async function holdCore(context: Pick<Tabs['context'], 'route'>): Promise<void> {
  await context.route('**/emulatorjs/data/cores/**', () => undefined)
  await context.route('https://cdn.emulatorjs.org/**', (route) => route.abort())
}

/** The game's start as EmulatorJS reports it, once its player stands. */
async function startGame(page: Page): Promise<void> {
  await page.waitForFunction('window.EJS_emulator?.textElem !== undefined')
  await page.evaluate(() => {
    const scope = globalThis as unknown as Player
    const player = scope.EJS_emulator
    player.textElem?.remove()
    player.game.classList.replace('ejs_game', 'ejs_canvas_parent')
    player.game.appendChild(player.canvas)
    scope.pressed = 0
    player.canvas.addEventListener('mousedown', () => {
      scope.pressed += 1
    })
    player.handleResize()
    player.started = true
    player.menu.open()
    player.callEvent('start')
  })
}

/** A move down to a point of the lower screen, with the bar closed before. The canvas lies under
 * the page's controls, so the page scrolls to it first: the mouse reaches nothing outside the
 * window, and nothing of the page or of EmulatorJS may lie over the point. */
async function moveToLowerScreen(page: Page): Promise<{ x: number; y: number }> {
  await page.evaluate(() => {
    ;(globalThis as unknown as Player).EJS_emulator.menu.close()
  })
  const canvas = page.locator('#game canvas')
  await canvas.scrollIntoViewIfNeeded()
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  const x = (box?.x ?? 0) + (box?.width ?? 0) / 2
  const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.75
  const onTop = await canvas.evaluate(
    (element, at) => {
      const { ownerDocument } = element as unknown as {
        ownerDocument: { elementFromPoint(x: number, y: number): unknown }
      }
      return ownerDocument.elementFromPoint(at.x, at.y) === element
    },
    { x, y },
  )
  expect(onTop, 'the canvas lies under the pointer').toBe(true)
  await page.mouse.move(x, y - 60)
  await page.mouse.move(x, y, { steps: 6 })
  return { x, y }
}

async function press(page: Page): Promise<void> {
  await page.mouse.down()
  await page.mouse.up()
}

/** Whether EmulatorJS's bar is what lies under the point. */
const barAt = (page: Page, at: { x: number; y: number }) =>
  page.locator('#game canvas').evaluate((element, point) => {
    const { ownerDocument } = element as unknown as {
      ownerDocument: {
        elementFromPoint(x: number, y: number): { closest(selector: string): unknown } | null
      }
    }
    return Boolean(ownerDocument.elementFromPoint(point.x, point.y)?.closest('.ejs_menu_bar'))
  }, at)

const pressed = (page: Page) => page.evaluate(() => (globalThis as unknown as Player).pressed)

/** The buttons of the bar that are in sight, by EmulatorJS's own names. An entry that is a list
 * holds the button first, then its icon and its words. */
const inSight = (page: Page) =>
  page.evaluate(() =>
    Object.entries((globalThis as unknown as Player).EJS_emulator.elements.bottomBar)
      .filter(([, buttons]) =>
        buttons.some(
          (entry) => (Array.isArray(entry) ? entry[0] : entry)?.style.display !== 'none',
        ),
      )
      .map(([name]) => name),
  )

const BREAKING = ['playPause', 'restart', 'saveState', 'loadState', 'cheat', 'cacheManager', 'exit']

test('keeps the bar from a click on the lower screen in live play', async ({ browser }) => {
  const { script, servers } = stack
  tabs = await openTabs(browser, script, [servers.showdown, GEN5], { sockets: [VITE_SOCKET] })
  await holdCore(tabs.context)
  await noCover(tabs.context)
  const showdown = await showdownTab(tabs, stack)
  await receive(showdown, battleTo(1).messages)
  const page = await gen5Tab(tabs)
  await page.setViewportSize({ width: 1280, height: 1000 })
  const opener = page.getByRole('button', { name: 'Sound and full screen' })
  await page.locator('#join').click()
  await pickDump(page)
  await expect(opener).toBeHidden()
  await startGame(page)
  const bar = page.locator('#game .ejs_menu_bar')
  await expect.soft(bar).toHaveClass(CLOSED, { timeout: 1000 })

  await moveToLowerScreen(page)
  await expect(bar).toHaveClass(CLOSED, { timeout: 1000 })
  await press(page)
  await expect(bar).toHaveClass(CLOSED, { timeout: 1000 })
  expect(await pressed(page)).toBe(1)
  await page.locator('#game canvas').click({ button: 'right' })
  await expect(page.locator('#game .ejs_context_menu')).toBeHidden()

  await opener.click()
  await expect(bar).not.toHaveClass(CLOSED)
  const shown = await inSight(page)
  expect(shown.filter((name) => BREAKING.includes(name))).toEqual([])
  expect(shown).toEqual(expect.arrayContaining(['settings', 'fullscreen']))
  // A stop pauses the game, and no Play button comes with it (#185).
  await page.evaluate(() => {
    ;(globalThis as unknown as Player).EJS_emulator.pause(true)
  })
  expect(await inSight(page)).not.toContain('playPause')
  expect(tabs.aborted).toEqual([])
  expect(tabs.errors).toEqual([])
  await tabs.context.close()
})

test('leaves a replay its bar', async ({ page }) => {
  await holdCore(page.context())
  await page.goto(`${GEN5}/`)
  await pickDump(page)
  await startGame(page)
  const bar = page.locator('#game .ejs_menu_bar')
  // The move brings the bar up, and on a player this narrow it slides over the lower screen: the
  // harm that live play keeps off. A press here would hit the bar or the canvas by how far the bar
  // has come, so the spec presses nothing and right-clicks high above the bar.
  const at = await moveToLowerScreen(page)
  await expect(bar).not.toHaveClass(CLOSED, { timeout: 1000 })
  await expect.poll(() => barAt(page, at)).toBe(true)
  await page.locator('#game canvas').click({ button: 'right', position: { x: 256, y: 100 } })
  await expect(page.locator('#game .ejs_context_menu')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sound and full screen' })).toBeHidden()
  expect(await inSight(page)).toEqual(expect.arrayContaining(['playPause', 'restart', 'saveState']))
})
