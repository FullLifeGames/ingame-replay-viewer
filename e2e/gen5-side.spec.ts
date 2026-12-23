// The Gen 5 page's panel and its button "Watch from the other side" (#220), without the dump and
// without the emulator: a picked test replay shows both players beside the game, the button turns
// the panel and the "Not shown" list round, the side holds for another pick and across a reload,
// and the pick of the dump turns the button off. The header is our own (zeros with the game's
// public code) and EmulatorJS's loader is blocked, so no game starts. With SIDE_FRAMES set to a
// folder, the spec writes the page there at 1280 and 1920 px. The Gen 5 dev server serves the
// page; it needs build/gen5/bw2.json and routine.json.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { GAME_CODE_OFFSET, HEADER_SIZE } from '../src/gen5/nds-header.ts'

const FRAMES = process.env.SIDE_FRAMES
const REPLAY = 'gen5ou-2718717830'
const OTHER = 'gen3ou-2718507084'

let gen5: ViteDevServer
let origin = ''
const errors: string[] = []

test.use({ viewport: { width: 1280, height: 800 } })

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

async function open(page: Page): Promise<void> {
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/emulatorjs/data/loader.js', (route) => route.abort())
  await page.goto(origin)
}

const button = (page: Page) => page.getByRole('button', { name: 'Watch from the other side' })
const panel = (page: Page) => page.locator('#panel p').allTextContents()
const rows = (page: Page) => page.locator('#not-shown-rows li').allTextContents()

/** The names of the panel's two lines without their side's word. */
async function names(page: Page): Promise<{ far: string; near: string }> {
  await expect(page.locator('#panel-far')).toHaveText(/^Far side: \S/)
  const [far = '', near = ''] = await panel(page)
  return { far: far.replace('Far side: ', ''), near: near.replace('Near side: ', '') }
}

const swapped = (side: { far: string; near: string }) => ({ far: side.near, near: side.far })

async function shot(page: Page, name: string): Promise<void> {
  if (FRAMES === undefined) return
  mkdirSync(FRAMES, { recursive: true })
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: width === 1280 ? 800 : 1080 })
    await page.locator('#stage').scrollIntoViewIfNeeded()
    await page.screenshot({ path: join(FRAMES, `${name}-${String(width)}.png`), fullPage: true })
  }
  await page.setViewportSize({ width: 1280, height: 800 })
}

test('names both players, turns them round and keeps the side', async ({ page }) => {
  await open(page)
  await expect(button(page)).toBeDisabled()
  await expect(page.locator('#beside')).toBeHidden()

  await page.locator('#replay').selectOption(REPLAY)
  const first = await names(page)
  // Each name carries its rating, and no turn stands before the start.
  expect(first.near).toMatch(/ \(\d+\)$/)
  expect(first.far).toMatch(/ \(\d+\)$/)
  await expect(page.locator('#panel-turn')).toHaveText('')
  const listed = await rows(page)
  expect(listed.length).toBeGreaterThan(0)
  await expect(button(page)).toBeEnabled()
  await shot(page, 'picked')

  await button(page).click()
  await expect(page.locator('#panel-near')).toHaveText(`Near side: ${first.far}`)
  expect(await names(page)).toEqual(swapped(first))
  await expect.poll(() => rows(page)).not.toEqual(listed)
  await shot(page, 'flipped')
  await button(page).click()
  await expect(page.locator('#panel-near')).toHaveText(`Near side: ${first.near}`)
  await expect.poll(() => rows(page)).toEqual(listed)

  // Another pick and a reload keep the side.
  await page.locator('#replay').selectOption(OTHER)
  await expect(page.locator('#panel-near')).not.toHaveText(`Near side: ${first.near}`)
  const other = await names(page)
  await button(page).click()
  await expect(page.locator('#panel-near')).toHaveText(`Near side: ${other.far}`)
  await page.locator('#replay').selectOption(REPLAY)
  await expect(page.locator('#panel-near')).toHaveText(`Near side: ${first.far}`)
  await page.reload()
  await page.locator('#replay').selectOption(REPLAY)
  await expect(page.locator('#panel-near')).toHaveText(`Near side: ${first.far}`)

  await page.locator('#replay').selectOption('')
  await expect(page.locator('#beside')).toBeHidden()
  await expect(button(page)).toBeDisabled()
})

test('turns the button off once the file is picked', async ({ page }) => {
  await open(page)
  await page.locator('#replay').selectOption(REPLAY)
  await expect(button(page)).toBeEnabled()
  const before = await names(page)
  await page.locator('#dump').setInputFiles({
    name: 'header.nds',
    mimeType: 'application/octet-stream',
    buffer: header(),
  })
  await expect(page.locator('#dump')).toBeDisabled()
  await expect(button(page)).toBeDisabled()
  await expect(page.locator('#replay')).toBeDisabled()
  expect(await names(page)).toEqual(before)
})
