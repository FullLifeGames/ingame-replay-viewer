// The Gen 5 page's option to hide the pale disc in a film set (#182), without the dump or the
// emulator: the box shows at a desktop width, the page keeps that width, and a tick survives a
// reload. The Gen 5 dev server serves the page; nothing is picked, so no game frame is drawn.
// With DISC_FRAMES set to a folder, the spec writes the page's frame at 1280 there.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { DISC_KEY } from '../src/web/gen5/disc-option.ts'

const DESKTOP = { width: 1280, height: 800 }
const FRAMES = process.env.DISC_FRAMES

/** What the page's window offers to `page.evaluate`; the e2e compiles without the DOM types. */
interface PageScope {
  document: {
    documentElement: { scrollWidth: number }
  }
  localStorage: { getItem(key: string): string | null }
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

/** The page at the desktop width, with its errors collected. */
async function openPage(page: Page): Promise<Page> {
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(origin)
  await expect(page.locator('#hide-disc')).toBeVisible()
  return page
}

const pageWidth = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as PageScope).document.documentElement.scrollWidth)

test('shows the option at a desktop width and keeps the page that wide', async ({ page }) => {
  await openPage(page)
  const label = page.getByText('Hide the pale disc under the Pokémon')
  await expect(label).toBeVisible()
  const box = await label.boundingBox()
  expect(box).not.toBeNull()
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(DESKTOP.width)
  if (FRAMES !== undefined) {
    mkdirSync(FRAMES, { recursive: true })
    await page.screenshot({ path: join(FRAMES, 'option-1280.png'), fullPage: true })
  }
  expect(await pageWidth(page)).toBeLessThanOrEqual(DESKTOP.width)
})

test('keeps a tick through a reload', async ({ page }) => {
  await openPage(page)
  const box = page.locator('#hide-disc')
  await expect(box).not.toBeChecked()
  await box.check()
  await page.reload()
  await expect(page.locator('#hide-disc')).toBeChecked()
  const stored = await page.evaluate(
    (key) => (globalThis as unknown as PageScope).localStorage.getItem(key),
    DISC_KEY,
  )
  expect(stored).toBe('hidden')
  await page.locator('#hide-disc').uncheck()
  await page.reload()
  await expect(page.locator('#hide-disc')).not.toBeChecked()
})
