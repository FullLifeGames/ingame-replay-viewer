// The team list under the game (#87): a replay that opens with Team Preview lists both teams of
// six, the far side first and each side in the log's order, on a phone-wide screen without a
// sideways scroll. Both lists start level when one heading wraps, and a second pick replaces them.
// A replay without Team Preview hides the list, and a gender sign stays on the line of its
// species' last word (#129), and a level's number on the line of its "Lv.". A double lists both
// teams of six too, though each side brings four (#160), and a side that showed an open team
// sheet shows each Pokémon's set under its name (#168). The page needs no dump for this.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { REPO_DIR } from '../scripts/rom-paths.ts'
import { readReplay } from '../src/script/replay.ts'
import { jsonFile } from '../src/script/saved-replay-testing.ts'
import { SHEET_REPLAY, withSheets } from '../src/web/sheets-testing.ts'
import { scrollWidth } from './page-text.ts'
import { guardRequests } from './requests.ts'

const GEN5 = 'smogtours-gen5ou-862240'
const GEN5_LADDER = 'gen5ou-2718717830'
const GEN3 = 'smogtours-gen3ou-994052'
const GEN9 = 'smogtours-gen9ou-886489'
const VGC = 'gen9vgc2026regf-2630713962'
const WIDTH = 390

test.use({ viewport: { width: WIDTH, height: 844 } })

const teams = (page: Page) => ({
  list: page.locator('#teams'),
  far: page.locator('#teams-far'),
  near: page.locator('#teams-near'),
  farMembers: page.locator('#teams-far-members li'),
  nearMembers: page.locator('#teams-near-members li'),
})

/** Where an element's top sits in the viewport, in CSS pixels. */
async function topOf(page: Page, selector: string): Promise<number> {
  const box = await page.locator(selector).boundingBox()
  if (box === null) throw new Error(`${selector} is not on the page`)
  return box.y
}

test('a Gen 5 pick lists both teams of six under the game, and a Gen 3 pick hides them', async ({
  page,
  baseURL,
}) => {
  const notSameOriginGets = await guardRequests(page, baseURL)
  await page.goto('/')
  const { list, far, near, farMembers, nearMembers } = teams(page)
  await expect(page.locator('#panel-far')).toHaveText('Far side: xXEricXx')
  await expect(list).toBeHidden()

  await page.getByLabel('Example replay').selectOption(GEN5)
  await expect(list).toBeVisible()
  await expect(page.locator('#teams h2')).toHaveText('Teams')
  await expect(far).toHaveText('Far side: Monai')
  await expect(near).toHaveText('Near side: tizio potente ao')
  await expect(far).toHaveText(await page.locator('#panel-far').innerText())
  await expect(near).toHaveText(await page.locator('#panel-near').innerText())
  await expect(farMembers).toHaveText([
    'Tyranitar ♂',
    'Conkeldurr ♂',
    'Landorus-Therian ♂',
    'Starmie',
    'Jirachi',
    'Latias ♀',
  ])
  await expect(nearMembers).toHaveText([
    'Tyranitar ♀',
    'Jirachi',
    'Terrakion',
    'Breloom ♀',
    'Starmie',
    'Landorus-Therian ♂',
  ])
  expect(await scrollWidth(page)).toBeLessThanOrEqual(WIDTH)

  await page.getByLabel('Example replay').selectOption(GEN3)
  await expect(page.locator('#panel-far')).toHaveText('Far side: xXEricXx')
  await expect(list).toBeHidden()
  expect(notSameOriginGets).toEqual([])
})

test('both lists start level when the near heading wraps to two lines', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Example replay').selectOption(GEN5)
  const { list, near } = teams(page)
  await expect(list).toBeVisible()
  await expect(near).toHaveText('Near side: tizio potente ao')
  const far = await topOf(page, '#teams-far-members li:first-child')
  const nearTop = await topOf(page, '#teams-near-members li:first-child')
  expect(Math.abs(far - nearTop)).toBeLessThanOrEqual(1)
  expect(await scrollWidth(page)).toBeLessThanOrEqual(WIDTH)
})

test('a second Gen 5 pick replaces both teams and their headings', async ({ page }) => {
  await page.goto('/')
  const { list, far, near, farMembers, nearMembers } = teams(page)
  await page.getByLabel('Example replay').selectOption(GEN5)
  await expect(far).toHaveText('Far side: Monai')

  await page.getByLabel('Example replay').selectOption(GEN5_LADDER)
  await expect(list).toBeVisible()
  await expect(far).toHaveText('Far side: abc2158 (1289)')
  await expect(near).toHaveText('Near side: isolatedstar (1336)')
  await expect(farMembers).toHaveText([
    'Ninetales ♂',
    'Volcarona ♂',
    'Starmie',
    'Darmanitan ♀',
    'Blissey ♀',
    'Ferrothorn ♂',
  ])
  await expect(nearMembers).toHaveText([
    'Ferrothorn ♀',
    'Keldeo',
    'Politoed ♂',
    'Tentacruel ♀',
    'Thundurus-Therian ♂',
    'Scizor ♀',
  ])
})

// Scene: a visitor picks the Gen 9 VGC example on a phone. The panel above the game and the lists
// under it hold the double before Start.
test('a double lists both teams of six under the two names of the panel', async ({
  page,
  baseURL,
}) => {
  const notSameOriginGets = await guardRequests(page, baseURL)
  await page.goto('/')
  const { list, far, near, farMembers, nearMembers } = teams(page)
  await expect(page.locator('#panel-far')).toHaveText('Far side: xXEricXx')

  await page.getByLabel('Example replay').selectOption(VGC)
  await expect(page.locator('#panel-far')).toHaveText('Far side: victorianvalues')
  await expect(page.locator('#panel-near')).toHaveText('Near side: Hoxeel')
  await expect(page.locator('#panel-turn')).toHaveText('Press Start to play it.')
  await expect(list).toBeVisible()
  await expect(far).toHaveText('Far side: victorianvalues')
  await expect(near).toHaveText('Near side: Hoxeel')
  await expect(farMembers).toHaveText([
    'Gothitelle ♀ Lv. 50',
    'Ursaluna-Bloodmoon ♂ Lv. 50',
    'Skeledirge ♂ Lv. 50',
    'Blissey ♀ Lv. 50',
    'Serperior ♀ Lv. 50',
    'Annihilape ♀ Lv. 50',
  ])
  await expect(nearMembers).toHaveText([
    'Torkoal ♂ Lv. 50',
    'Lilligant-Hisui ♀ Lv. 50',
    'Typhlosion-Hisui ♂ Lv. 50',
    'Krookodile ♀ Lv. 50',
    'Maushold Lv. 50',
    'Jumpluff ♂ Lv. 50',
  ])
  expect(await scrollWidth(page)).toBeLessThanOrEqual(WIDTH)
  expect(notSameOriginGets).toEqual([])
})

/** The VGC test replay with invented open team sheets on both sides, as a saved replay file. */
function sheetReplay(): string {
  const path = join(REPO_DIR, 'test', 'fixtures', 'replays', 'doubles', `${SHEET_REPLAY}.json`)
  const replay = readReplay(JSON.parse(readFileSync(path, 'utf8')))
  return jsonFile({ ...replay, log: withSheets(replay.log) })
}

// Scene: a visitor on a phone opens a VGC replay whose players showed their open team sheets.
// Each of the twelve shows its set in two lines under its name, and the page keeps its width.
test('a double with open team sheets lists each set under its Pokémon at 390 px', async ({
  page,
  baseURL,
}) => {
  const notSameOriginGets = await guardRequests(page, baseURL)
  await page.goto('/')
  await page.locator('#replay-file').setInputFiles({
    name: `${SHEET_REPLAY}.json`,
    mimeType: 'application/json',
    buffer: Buffer.from(sheetReplay()),
  })
  const { list, near, farMembers, nearMembers } = teams(page)
  await expect(list).toBeVisible()
  await expect(near).toHaveText('Near side: Hoxeel')
  await expect(farMembers.nth(1)).toHaveText(
    "Ursaluna-Bloodmoon ♂ Lv. 50 Life Orb · Mind's Eye · Tera Normal Blood Moon, Earth Power, Hyper Voice, Protect",
    { useInnerText: true },
  )
  // Krookodile holds no item: its set line starts with the ability.
  await expect(nearMembers.nth(3).locator('.set-line')).toHaveText([
    'Intimidate · Tera Dark',
    'Knock Off, High Horsepower, Rock Slide, Protect',
  ])
  await expect(farMembers.locator('.set-line')).toHaveCount(12)
  await expect(nearMembers.locator('.set-line')).toHaveCount(12)
  const far = await topOf(page, '#teams-far-members li:first-child')
  const nearTop = await topOf(page, '#teams-near-members li:first-child')
  expect(Math.abs(far - nearTop)).toBeLessThanOrEqual(1)
  expect(await scrollWidth(page)).toBeLessThanOrEqual(WIDTH)
  expect(notSameOriginGets).toEqual([])
})

/** A text node as `page.evaluate` sees it; the e2e compiles without the DOM types. */
interface TextNode {
  readonly textContent: string | null
}

/** What the page's document offers for a range over words. */
interface RangeDocument {
  querySelectorAll(selectors: string): ArrayLike<{ readonly firstChild: TextNode | null }>
  createRange(): {
    setStart(node: TextNode, at: number): void
    setEnd(node: TextNode, at: number): void
    getClientRects(): ArrayLike<{ readonly top: number; readonly height: number }>
  }
}

/**
 * The boxes of the text from `words` to the end of the first of `items` that holds them: how many,
 * and how far apart their tops lie against half the lowest box's height. The text shares a line
 * while the spread stays under it.
 */
async function lineSpread(page: Page, items: string, words: string) {
  return page.evaluate(
    ([selectors, wanted]) => {
      const { document } = globalThis as unknown as { document: RangeDocument }
      const text = Array.from(document.querySelectorAll(selectors), (item) => item.firstChild).find(
        (node) => node?.textContent?.includes(wanted) === true,
      )
      if (text === undefined || text === null) throw new Error(`no item holds ${wanted}`)
      const whole = text.textContent ?? ''
      const range = document.createRange()
      range.setStart(text, whole.indexOf(wanted))
      range.setEnd(text, whole.length)
      const boxes = Array.from(range.getClientRects())
      const tops = boxes.map(({ top }) => top)
      return {
        boxes: boxes.length,
        spread: Math.max(...tops) - Math.min(...tops),
        half: Math.min(...boxes.map(({ height }) => height)) / 2,
      }
    },
    [items, words] as const,
  )
}

test("a gender sign stays on its species' line at 390 px", async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Example replay').selectOption(GEN9)
  const { list, near } = teams(page)
  await expect(list).toBeVisible()
  await expect(near).toHaveText('Near side: Setsu')
  const ogerpon = page.locator('#teams-near-members li', { hasText: 'Ogerpon-Wellspring' })
  await expect(ogerpon).toHaveText('Ogerpon-Wellspring ♀')
  // The range runs over "Wellspring ♀", the item's last word and its sign.
  const { boxes, spread, half } = await lineSpread(page, '#teams-near-members li', 'Wellspring')
  expect(boxes).toBeGreaterThan(0)
  expect(spread).toBeLessThan(half)
  expect(await scrollWidth(page)).toBeLessThanOrEqual(WIDTH)
})

test("a level's number stays on the line of its Lv. at 390 px", async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Example replay').selectOption(VGC)
  const lilligant = '#teams-near-members li:nth-child(2)'
  await expect(page.locator(lilligant)).toHaveText('Lilligant-Hisui ♀ Lv. 50')
  const { boxes, spread, half } = await lineSpread(page, lilligant, 'Lv.')
  expect(boxes).toBeGreaterThan(0)
  expect(spread).toBeLessThan(half)
  expect(await scrollWidth(page)).toBeLessThanOrEqual(WIDTH)
})
