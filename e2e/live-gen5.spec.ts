// Live play on the Gen 5 page through the add-on (#178), without the dump or the emulator. The
// Gen 5 dev server serves the page at /?live=1; our stand-in for Showdown's old client takes the
// battle's messages; the built user script runs in both tabs through the script manager's stand-in
// (e2e/live-tabs.ts). The battle runs in @pkmn/sim in the test process. The page loads the build
// files and waits for the dump, so no game frame is drawn. No request leaves the two origins.
// With LIVE_PANEL_FRAMES set to a folder, the spec writes the page's frames there at 390 and 1280,
// and the line above the game at 1280 x 720 and 1920 x 1080.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import { PRNG } from '@pkmn/sim'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { addonHeader, bundleAddon } from '../scripts/live-addon.ts'
import {
  LIVE_TEAMS,
  type LiveGame,
  playRound,
  startedBattle,
} from '../src/gen5/backend/live-testing.ts'
import { inRoom, ROOM } from '../src/web/addon/testing.ts'
import { refusedLine, SENT_LINE, stopLine } from '../src/web/gen5/live-words.ts'
import { SAID } from '../src/web/practice/live-said.ts'
import { CLIENT_OBJECT, openTabs, startTabServers, type Tabs } from './live-tabs.ts'

const GEN5 = 'http://127.0.0.1:5183'
/** The join head a Showdown tab gets before the battle's log (R56). */
const HEAD = '|init|battle\n|title|p1 vs. p2\n'
const PHONE = { width: 390, height: 844 }
const FRAMES = process.env.LIVE_PANEL_FRAMES

/** What the tabs' windows offer to `page.evaluate`; the e2e compiles without the DOM types. */
type StandInScope = { standIn: { own: unknown } } & Record<
  string,
  { receive(text: string): void } | undefined
>
interface Gen5Scope {
  gen5: { live?: { progress(): { phase: string; builds: number; stopped?: string } } }
  document: { documentElement: { scrollWidth: number } }
  dispatchEvent(event: unknown): boolean
  PageTransitionEvent: new (type: string, init: { persisted: boolean }) => unknown
}

let servers: Awaited<ReturnType<typeof startTabServers>>
let gen5: ViteDevServer
let script = ''
let tabs: Tabs

test.describe.configure({ timeout: 120_000 })

test.beforeAll(async () => {
  servers = await startTabServers()
  gen5 = await startGen5Server()
  const { code } = await bundleAddon()
  const header = addonHeader({
    pageOrigin: GEN5,
    practiceOrigin: servers.showdown,
    showdown: true,
    builtAt: Date.now(),
  })
  script = header + code
})

test.afterAll(async () => {
  await gen5.close()
  await servers.close()
})

/** The tabs' guard lets the dev server's own socket through, whatever its token, and no other. */
const VITE_SOCKET = 'ws://127.0.0.1:5183/'

test.beforeEach(async ({ browser }) => {
  tabs = await openTabs(browser, script, [servers.showdown, GEN5], { sockets: [VITE_SOCKET] })
})

// Spec 7, "leaves the two origins never", after every test.
test.afterEach(async () => {
  expect(tabs.aborted).toEqual([])
  expect(tabs.errors).toEqual([])
  await tabs.context.close()
})

/** The first player's messages through `turn`, as a Showdown tab that joined at the start. */
function battleTo(turn: number): { game: LiveGame; messages: string[] } {
  const { game } = startedBattle(LIVE_TEAMS)
  const prng = new PRNG('5,6,7,8')
  while (!game.live.p1.log.includes(`|turn|${String(turn)}\n`)) playRound(game, prng)
  const [first = '', ...rest] = game.messages.p1
  return { game, messages: [`${HEAD}${first}`, ...rest] }
}

/** What a Showdown tab that joins now gets: the whole log in one message, then the request. */
function joinedNow(game: LiveGame): string[] {
  const all = game.messages.p1
  const log = all.filter((text) => !text.startsWith('|request|')).join('\n')
  const request = all.findLast((text) => text.startsWith('|request|')) ?? ''
  return [`${HEAD}${log}`, request]
}

/** The Showdown tab with the old client, once the add-on has hooked it. */
async function showdownTab(): Promise<Page> {
  const tab = await tabs.open(`${servers.showdown}/${ROOM}?client=old`)
  await hooked(tab)
  return tab
}

const hooked = (tab: Page) =>
  tab.waitForFunction((name) => {
    const scope = globalThis as unknown as StandInScope
    return scope[name] !== undefined && scope[name].receive !== scope.standIn.own
  }, CLIENT_OBJECT.old)

async function receive(tab: Page, texts: readonly string[]): Promise<void> {
  await tab.evaluate(
    ([name, all]) => {
      for (const text of all) (globalThis as unknown as StandInScope)[name]?.receive(text)
    },
    [CLIENT_OBJECT.old, texts.map((text) => inRoom(text))] as const,
  )
}

/** The Gen 5 page in live play, once it has loaded the build files and found the add-on. */
async function gen5Tab(): Promise<Page> {
  const tab = await tabs.open(`${GEN5}/?live=1`)
  await expect(tab.locator('#join')).toBeEnabled({ timeout: 60_000 })
  return tab
}

const progress = (tab: Page) =>
  tab.evaluate(() => (globalThis as unknown as Gen5Scope).gen5.live?.progress())

/** The page's frames at 390 and 1280 when LIVE_PANEL_FRAMES names a folder. */
async function frame(tab: Page, name: string): Promise<void> {
  if (FRAMES === undefined) return
  mkdirSync(FRAMES, { recursive: true })
  const size = tab.viewportSize()
  for (const width of [PHONE.width, 1280]) {
    await tab.setViewportSize({ width, height: PHONE.height })
    await tab.screenshot({ path: join(FRAMES, `${name}-${String(width)}.png`), fullPage: true })
  }
  if (size !== null) await tab.setViewportSize(size)
}

test('offers the add-on when it finds none', async ({ browser }) => {
  const bare = await openTabs(browser, '', [GEN5], { sockets: [VITE_SOCKET] })
  const tab = await bare.open(`${GEN5}/?live=1`)
  await expect(tab.locator('#link')).toHaveText(SAID.noAddon, { timeout: 60_000 })
  await expect(tab.locator('#live-install a')).toHaveAttribute('href', '/live/addon.user.js')
  await expect(tab.locator('#join')).toBeDisabled()
  expect(bare.aborted).toEqual([])
  await bare.context.close()
})

test('joins the battle and hands the game every message', async () => {
  const showdown = await showdownTab()
  await receive(showdown, battleTo(1).messages)
  const tab = await gen5Tab()
  await frame(tab, 'before-join')
  await tab.locator('#join').click()
  await expect.poll(() => progress(tab)).toEqual({ phase: 'waiting', builds: 1 })
  await expect(tab.locator('#link')).toHaveText('')
  await frame(tab, 'waiting')
})

test('says when the Showdown tab closes, and plays on when it is back', async () => {
  const { game, messages } = battleTo(1)
  const showdown = await showdownTab()
  await receive(showdown, messages)
  const tab = await gen5Tab()
  await tab.locator('#join').click()
  await expect.poll(() => progress(tab)).toEqual({ phase: 'waiting', builds: 1 })
  await showdown.evaluate(() => {
    const scope = globalThis as unknown as Gen5Scope
    scope.dispatchEvent(new scope.PageTransitionEvent('pagehide', { persisted: false }))
  })
  await expect(tab.locator('#link')).toHaveText(SAID.closed)
  await frame(tab, 'closed')
  await tabs.reload(showdown)
  await hooked(showdown)
  await receive(showdown, joinedNow(game))
  await expect(tab.locator('#link')).toHaveText('')
  expect(await progress(tab)).toEqual({ phase: 'waiting', builds: 1 })
})

// The tabs' fake clocks need not agree to the ms; the Join comes first (as in live-addon.spec.ts).
test('says Showdown changed its page', async () => {
  const tab = await gen5Tab()
  await tab.locator('#join').click()
  await expect(tab.locator('#link')).toHaveText(SAID.noBattle)
  await tabs.context.clock.install()
  await tabs.open(`${servers.showdown}/${ROOM}?client=none`)
  await tabs.context.clock.runFor(10_000)
  await expect(tab.locator('#link')).toHaveText(SAID.unknownClient)
})

test('refuses a battle past turn 1', async () => {
  const showdown = await showdownTab()
  await receive(showdown, joinedNow(battleTo(3).game))
  const tab = await gen5Tab()
  await tab.locator('#join').click()
  const line = refusedLine({ kind: 'turn', turn: 3 })
  await expect(tab.locator('#status')).toHaveText(line)
  expect(await progress(tab)).toMatchObject({ phase: 'stopped', stopped: line })
  await frame(tab, 'turn')
})

/** The two sizes the line above the game is made for: a low window and a large one. */
const DESKTOPS = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
]

/** Where the game stands below the top of the line's room, and how high that room is. */
async function room(tab: Page): Promise<{ above: number; height: number }> {
  const line = await tab.locator('#above-game').boundingBox()
  const game = await tab.locator('#game').boundingBox()
  return { above: (game?.y ?? 0) - (line?.y ?? 0), height: line?.height ?? 0 }
}

const scrollTo = (tab: Page, selector: string, block: 'start' | 'end') =>
  tab.locator(selector).evaluate((element, to) => {
    ;(element as unknown as { scrollIntoView(options: object): void }).scrollIntoView({ block: to })
  }, block)

/** The frames of both sentences when LIVE_PANEL_FRAMES names a folder. The page draws no game
 * without a dump, so the spec writes each sentence into the line itself. */
async function sentenceFrames(tab: Page): Promise<void> {
  if (FRAMES === undefined) return
  mkdirSync(FRAMES, { recursive: true })
  const why = 'step 18 "action" did not hold within 4000 frames'
  for (const [name, text] of Object.entries({ stop: stopLine(why), sent: SENT_LINE })) {
    await tab.locator('#above-game p').evaluate((element, line) => {
      ;(element as unknown as { textContent: string }).textContent = line
    }, text)
    for (const size of DESKTOPS) {
      await tab.setViewportSize(size)
      await scrollTo(tab, '#above-game', 'start')
      const file = `${name}-${String(size.width)}x${String(size.height)}.png`
      await tab.screenshot({ path: join(FRAMES, file) })
    }
  }
}

test('shows a stop directly above the game, which does not move', async () => {
  const showdown = await showdownTab()
  await receive(showdown, joinedNow(battleTo(3).game))
  const tab = await gen5Tab()
  const line = tab.locator('#above-game p')
  for (const size of DESKTOPS) {
    await tab.setViewportSize(size)
    await expect(line).toHaveText('')
  }
  const before = await room(tab)
  await tab.locator('#join').click()
  await expect(line).toHaveText(refusedLine({ kind: 'turn', turn: 3 }))
  expect(await room(tab)).toEqual(before)
  for (const size of DESKTOPS) {
    await tab.setViewportSize(size)
    await scrollTo(tab, '#above-game', 'start')
    const text = await line.boundingBox()
    const game = await tab.locator('#game').boundingBox()
    const gap = (game?.y ?? 0) - (text?.y ?? 0) - (text?.height ?? 0)
    expect(gap).toBeGreaterThanOrEqual(0)
    expect(gap).toBeLessThanOrEqual(10)
    // The player taps the lower screen: the line stays in sight with the game's foot in view.
    await scrollTo(tab, '#game', 'end')
    await expect(line).toBeInViewport({ ratio: 1 })
  }
  await sentenceFrames(tab)
})

test('fits the steps on one phone screen', async () => {
  const tab = await gen5Tab()
  await tab.setViewportSize(PHONE)
  await tab.locator('#join').click()
  await expect(tab.locator('#link')).toHaveText(SAID.noBattle)
  for (const selector of ['#live-steps', '#join', '#link', '#status']) {
    const box = await tab.locator(selector).boundingBox()
    expect(box, selector).not.toBeNull()
    expect((box?.y ?? 0) + (box?.height ?? 0), selector).toBeLessThanOrEqual(PHONE.height)
  }
  const wide = await tab.evaluate(
    () => (globalThis as unknown as Gen5Scope).document.documentElement.scrollWidth,
  )
  expect(wide).toBeLessThanOrEqual(PHONE.width)
})
