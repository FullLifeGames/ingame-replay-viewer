// Live play on the Gen 5 page through the add-on (#178), without the dump or the emulator. The
// Gen 5 dev server serves the page at /?live=1; our stand-in for Showdown's old client takes the
// battle's messages; the built user script runs in both tabs through the script manager's stand-in
// (e2e/live-tabs.ts). The battle runs in @pkmn/sim in the test process. The page loads the build
// files and waits for the dump, so no game frame is drawn. No request leaves the two origins.
// With LIVE_PANEL_FRAMES set to a folder, the spec writes the page's frames there at 390 and 1280,
// and the line above the game at 1280 x 720 and 1920 x 1080.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { Dex } from '@pkmn/dex'
import { expect, type Page, test } from '@playwright/test'

import { ROOM } from '../src/web/addon/testing.ts'
import { refusedLine, SENT_LINE, stopLine } from '../src/web/gen5/live-words.ts'
import { droppedRow } from '../src/web/not-shown-list.ts'
import { notShownList } from '../src/web/not-shown-parts.ts'
import { SAID } from '../src/web/practice/live-said.ts'
import {
  battleTo,
  closeLiveStack,
  GEN5,
  gen5Tab,
  hooked,
  joinedNow,
  type LiveStack,
  receive,
  showdownTab,
  startLiveStack,
  VITE_SOCKET,
} from './live-gen5-tabs.ts'
import { openTabs, type Tabs } from './live-tabs.ts'

const PHONE = { width: 390, height: 844 }
const FRAMES = process.env.LIVE_PANEL_FRAMES

interface Gen5Scope {
  gen5: { live?: { progress(): { phase: string; builds: number; stopped?: string } } }
  document: { documentElement: { scrollWidth: number } }
  dispatchEvent(event: unknown): boolean
  PageTransitionEvent: new (type: string, init: { persisted: boolean }) => unknown
}

let stack: LiveStack
let tabs: Tabs

test.describe.configure({ timeout: 120_000 })

test.beforeAll(async () => {
  stack = await startLiveStack()
})

test.afterAll(async () => {
  await closeLiveStack(stack)
})

test.beforeEach(async ({ browser }) => {
  const { script, servers } = stack
  tabs = await openTabs(browser, script, [servers.showdown, GEN5], { sockets: [VITE_SOCKET] })
})

// Spec 7, "leaves the two origins never", after every test.
test.afterEach(async () => {
  expect(tabs.aborted).toEqual([])
  expect(tabs.errors).toEqual([])
  await tabs.context.close()
})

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
  const showdown = await showdownTab(tabs, stack)
  await receive(showdown, battleTo(1).messages)
  const tab = await gen5Tab(tabs)
  await frame(tab, 'before-join')
  await tab.locator('#join').click()
  await expect.poll(() => progress(tab)).toEqual({ phase: 'waiting', builds: 1 })
  await expect(tab.locator('#link')).toHaveText('')
  // The column of the list comes with Black 2, which has not started (#241).
  await expect(tab.locator('#beside')).toBeHidden()
  await frame(tab, 'waiting')
})

test('says when the Showdown tab closes, and plays on when it is back', async () => {
  const { game, messages } = battleTo(1)
  const showdown = await showdownTab(tabs, stack)
  await receive(showdown, messages)
  const tab = await gen5Tab(tabs)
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
  const tab = await gen5Tab(tabs)
  await tab.locator('#join').click()
  await expect(tab.locator('#link')).toHaveText(SAID.noBattle)
  await tabs.context.clock.install()
  await tabs.open(`${stack.servers.showdown}/${ROOM}?client=none`)
  await tabs.context.clock.runFor(10_000)
  await expect(tab.locator('#link')).toHaveText(SAID.unknownClient)
})

test('refuses a battle past turn 1', async () => {
  const showdown = await showdownTab(tabs, stack)
  await receive(showdown, joinedNow(battleTo(3).game))
  const tab = await gen5Tab(tabs)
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
  const showdown = await showdownTab(tabs, stack)
  await receive(showdown, joinedNow(battleTo(3).game))
  const tab = await gen5Tab(tabs)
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

/** A low window and the common laptop one, where the longest sentences need the most lines. */
const NARROW_DESKTOPS = [
  { width: 1024, height: 768 },
  { width: 1366, height: 768 },
]

/** The longest name among Gen 5's species or abilities. */
const longestName = (all: readonly { name: string; isNonstandard: unknown }[]) =>
  all
    .filter((entry) => !entry.isNonstandard)
    .reduce((longest, { name }) => (name.length > longest.length ? name : longest), '')

const SPECIES = longestName(Dex.forGen(5).species.all())
const ABILITY = longestName(Dex.forGen(5).abilities.all())

/** The longest sentences the line holds, with Gen 5's longest names. The first is the longest and
 * needs three lines at 1024 px: the stop for a fainted Pokémon sent in again, in the words of
 * src/gen5/backend/party-state.ts. A stop can quote a whole log line, which has no longest; the
 * line scrolls inside its room past that. */
const LONGEST = [
  stopLine(
    `log line 888: the log sends in ${SPECIES}, which fainted; the log shows 5 of the team’s 6 ` +
      `Pokémon, so a Zoroark it never shows may have fainted as ${SPECIES}`,
  ),
  stopLine(
    `line 888: the client cannot follow "|-damage|p1a: ${SPECIES}|100/100|[from] ability: ` +
      `${ABILITY}|[of] p2a: ${SPECIES}"`,
  ),
  refusedLine({
    kind: 'spread',
    who: `your ${SPECIES}`,
    stat: { name: 'Special Defense', value: 299, level: 100 },
  }),
]

test('holds the longest sentences whole above the game', async () => {
  const tab = await gen5Tab(tabs)
  const line = tab.locator('#above-game p')
  for (const size of NARROW_DESKTOPS) {
    await tab.setViewportSize(size)
    await line.evaluate((element) => {
      ;(element as unknown as { textContent: string }).textContent = ''
    })
    const before = await room(tab)
    for (const sentence of LONGEST) {
      await line.evaluate((element, text) => {
        ;(element as unknown as { textContent: string }).textContent = text
      }, sentence)
      const inner = await line.evaluate((element) => {
        const box = element as unknown as { scrollHeight: number; clientHeight: number }
        return box.scrollHeight - box.clientHeight
      })
      expect(inner, `${String(size.width)}: ${sentence}`).toBeLessThanOrEqual(0)
      expect(await room(tab)).toEqual(before)
      const text = await line.boundingBox()
      const game = await tab.locator('#game').boundingBox()
      const gap = (game?.y ?? 0) - (text?.y ?? 0) - (text?.height ?? 0)
      expect(gap).toBeGreaterThanOrEqual(0)
      expect(gap).toBeLessThanOrEqual(10)
    }
  }
})

test('fits the steps on one phone screen', async () => {
  const tab = await gen5Tab(tabs)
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

/** Writes a list beside the game through the page's own view, as live play does once Black 2
 * starts. No game runs here. */
const writeList = (tab: Page, lines: readonly string[]) => {
  const rows = lines.map((text, line) =>
    droppedRow({ line, reason: text === '|' ? 'spacer' : 'chat', text }),
  )
  const list = JSON.stringify(notShownList(rows))
  return tab.evaluate(`import('/not-shown-view.ts').then((view) => view.growNotShown(${list}))`)
}

/** Where the column of the list stands, seen from the game's: right of it or under it. */
async function beside(tab: Page): Promise<{ right: boolean; under: boolean }> {
  const game = await tab.locator('#screen').boundingBox()
  const list = await tab.locator('#beside').boundingBox()
  if (game === null || list === null) throw new Error('the game or the list has no box')
  return { right: list.x >= game.x + game.width, under: list.y >= game.y + game.height }
}

test('stands the list beside the game, without the players’ panel', async () => {
  const tab = await gen5Tab(tabs)
  await tab.setViewportSize({ width: 1280, height: 720 })
  await writeList(tab, ['|', '|c|a|hi'])
  await expect(tab.locator('#not-shown')).toHaveText('Not shown in the game (1)')
  await expect(tab.locator('#panel')).toBeHidden()
  expect(await beside(tab)).toMatchObject({ right: true })
  // The closed part stays open while the list grows.
  await tab.locator('#not-shown-apart-summary').click()
  await writeList(tab, ['|', '|c|a|hi', '|c|b|ho'])
  await expect(tab.locator('#not-shown-rows li')).toHaveCount(2)
  await expect(tab.locator('#not-shown-apart-rows li')).toBeVisible()
  await tab.setViewportSize({ width: 800, height: 720 })
  expect(await beside(tab)).toMatchObject({ under: true })
})
