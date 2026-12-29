// The Gen 5 page's "Not shown" list and its picker (#204), without the dump and without the
// emulator: the visitor picks a test replay and hands over a header of our own (4,096 zero bytes
// with the game's public code where the page looks for it), and EmulatorJS's loader is blocked, so
// no game starts and the list stands. The rows hold no empty line, time stamp or end-of-turn mark;
// those sit in a closed part under them, with their count in its summary, and open by keyboard.
// The picker stands by generation, the double last, and the page keeps 1280 px. A replay file
// picked after it, with none of those lines, takes the closed part away and writes the list anew
// (#232); the spec makes that file from the tracked replay, and hands over no header there, since a
// start takes the replay field away. With
// NOT_SHOWN_FRAMES set to a folder, the spec writes the list closed and open there (at 1280, scale
// 2). The Gen 5 dev server serves the page; it needs build/gen5/bw2.json and routine.json.
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { GAME_CODE_OFFSET, HEADER_SIZE } from '../src/gen5/nds-header.ts'

const DESKTOP = { width: 1280, height: 800 }
const FRAMES = process.env.NOT_SHOWN_FRAMES
const REPLAY = 'gen5ou-2718717830'
/** What a row says of the reasons that leave nothing out of the battle (#270). */
const NOTHING =
  /^Line \d+, (?:a line with nothing to show|a time stamp|the server's end-of-turn mark|a rule of the format|the battle's format and settings|Team Preview)(?::|$)/
const SUMMARY =
  "115 more log lines leave nothing out of the battle: empty lines, time stamps, the server's end-of-turn marks, the format and its rules, and Team Preview"

/** What the page's window offers to `page.evaluate`; the e2e compiles without the DOM types. */
interface PageScope {
  document: { documentElement: { scrollWidth: number } }
}

let gen5: ViteDevServer
let origin = ''
const errors: string[] = []

test.use({ viewport: DESKTOP, deviceScaleFactor: 2 })

test.beforeAll(async () => {
  gen5 = await startGen5Server()
  origin = gen5.resolvedUrls?.local[0] ?? ''
})

test.afterAll(async () => {
  await gen5.close()
})

test.afterEach(() => {
  expect(errors.splice(0)).toEqual([])
})

/** A header of our own: the game's public code at its place, zeros elsewhere. */
function header(): Buffer {
  const bytes = Buffer.alloc(HEADER_SIZE)
  bytes.write('IREO', GAME_CODE_OFFSET, 'ascii')
  return bytes
}

/** The page with `REPLAY` picked and the header handed over, EmulatorJS's loader blocked. */
async function openList(page: Page): Promise<void> {
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/emulatorjs/data/loader.js', (route) => route.abort())
  await page.goto(origin)
  await page.locator('#replay').selectOption(REPLAY)
  await page.locator('#dump').setInputFiles({
    name: 'header.nds',
    mimeType: 'application/octet-stream',
    buffer: header(),
  })
  await expect(page.locator('#not-shown-apart')).toBeAttached()
  await expect(page.locator('#beside')).toBeVisible()
}

/** The replay file of `REPLAY` without its empty lines, time stamps and end-of-turn marks. */
function withoutNothingLines(): Buffer {
  const path = join(import.meta.dirname, '..', 'test', 'fixtures', 'replays', `${REPLAY}.json`)
  const replay = JSON.parse(readFileSync(path, 'utf8')) as { log: string }
  const holds = (line: string) =>
    line !== '' && line !== '|' && line !== '|upkeep' && !line.startsWith('|t:|')
  const log = replay.log.split('\n').filter(holds).join('\n')
  return Buffer.from(JSON.stringify({ ...replay, log }))
}

const pageWidth = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as PageScope).document.documentElement.scrollWidth)

async function shot(page: Page, name: string): Promise<void> {
  if (FRAMES === undefined) return
  mkdirSync(FRAMES, { recursive: true })
  await page.screenshot({ path: join(FRAMES, name) })
}

test('parts the rows that leave nothing out under the list, closed', async ({ page }) => {
  await openList(page)
  const rows = await page.locator('#not-shown-rows li').allTextContents()
  expect(rows.length).toBeGreaterThan(0)
  expect(rows.filter((row) => NOTHING.test(row))).toEqual([])
  expect(rows.filter((row) => row.includes('|t:|') || row.includes('|upkeep'))).toEqual([])
  await expect(page.locator('#not-shown')).toHaveText(
    `Not shown in the game (${String(rows.length)})`,
  )
  const apart = page.locator('#not-shown-apart')
  await expect(apart).toBeVisible()
  await expect(apart).not.toHaveAttribute('open')
  await expect(page.locator('#not-shown-apart-summary')).toHaveText(SUMMARY)
  await expect(page.locator('#not-shown-apart-rows li').first()).toBeHidden()
  await shot(page, 'not-shown-closed.png')
  expect(await pageWidth(page)).toBeLessThanOrEqual(DESKTOP.width)
})

test('opens by keyboard and holds exactly the 115 rows', async ({ page }) => {
  await openList(page)
  await page.locator('#not-shown-apart-summary').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#not-shown-apart')).toHaveAttribute('open', '')
  const apart = await page.locator('#not-shown-apart-rows li').allTextContents()
  expect(apart).toHaveLength(115)
  expect(apart.filter((row) => NOTHING.test(row))).toHaveLength(apart.length)
  await expect(page.locator('#not-shown-apart-rows li').first()).toBeVisible()
  await expect(page.locator('#not-shown-apart-counts li')).toHaveCount(6)
  await shot(page, 'not-shown-open.png')
  expect(await pageWidth(page)).toBeLessThanOrEqual(DESKTOP.width)
  await page.keyboard.press('Space')
  await expect(page.locator('#not-shown-apart')).not.toHaveAttribute('open')
})

// A Gen 5 log holds its format's lines whatever else it holds, so the part never goes (#270).
test('shuts the closed part at a second pick, with that log’s rows', async ({ page }) => {
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(origin)
  await page.locator('#replay').selectOption(REPLAY)
  await expect(page.locator('#replay-file')).toBeEnabled()
  const apart = page.locator('#not-shown-apart')
  await expect(apart).toBeVisible()
  await page.locator('#not-shown-apart-summary').click()
  await expect(apart).toHaveAttribute('open', '')
  const before = await page.locator('#not-shown-rows li').allTextContents()
  await page.locator('#replay-file').setInputFiles({
    name: 'fewer-lines.json',
    mimeType: 'application/json',
    buffer: withoutNothingLines(),
  })
  await expect(apart).not.toHaveAttribute('open')
  // The format, its rules and Team Preview stay: the 115 rows without the 88 lines taken out.
  await expect(page.locator('#not-shown-apart-rows li')).toHaveCount(27)
  await expect.poll(() => page.locator('#not-shown-rows li').allTextContents()).not.toEqual(before)
  await expect(page.locator('#not-shown')).toHaveText(
    `Not shown in the game (${String(before.length)})`,
  )
})

test('offers the replays by generation, the double last', async ({ page }) => {
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(origin)
  const labels = await page.locator('#replay option').allTextContents()
  const gens = labels.slice(1).map((label) => /^Gen (\d)/.exec(label)?.[1])
  expect(gens.every((gen) => gen !== undefined)).toBe(true)
  const singles = gens.slice(0, -1).map(Number)
  expect(singles).toEqual(singles.toSorted((a, b) => a - b))
  expect(new Set(singles)).toEqual(new Set([1, 2, 3, 4, 5]))
  expect(labels.at(-1)).toMatch(/^Gen 5 VGC/)
})
