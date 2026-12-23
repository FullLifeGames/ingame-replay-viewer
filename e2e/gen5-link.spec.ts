// "Replay link or ID" on the Gen 5 page (#220), without the dump and without the emulator:
// Showdown is a route that answers from the test fixture, so no request leaves the machine. A
// linked replay shows its panel and its "Not shown" list, `?p2` sets the side for that replay
// alone, a generation Black 2 does not play and a failed fetch leave the replay shown before, and
// the pick of the dump turns the form off. With LINK_FRAMES set to a folder, the spec writes the
// page there. The Gen 5 dev server serves the page; it needs build/gen5/bw2.json and routine.json.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { GAME_CODE_OFFSET, HEADER_SIZE } from '../src/gen5/nds-header.ts'
import { loadReplay, routeShowdown, showdownUrl } from './showdown.ts'

const FRAMES = process.env.LINK_FRAMES
const LINKED = 'gen5ou-2718717830'
const NEWER = 'gen9ou-2719598518'
const MISSING = 'gen5ou-1'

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

async function open(page: Page): Promise<void> {
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/emulatorjs/data/loader.js', (route) => route.abort())
  await routeShowdown(page, LINKED)
  await routeShowdown(page, NEWER)
  await page.route(showdownUrl(MISSING), (route) =>
    route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '' }),
  )
  await page.goto(origin)
}

const status = (page: Page) => page.getByRole('status').filter({ visible: true })
const nearLine = (page: Page) => page.locator('#panel-near')
const rows = (page: Page) => page.locator('#not-shown-rows li').allTextContents()

async function shot(page: Page, name: string): Promise<void> {
  if (FRAMES === undefined) return
  mkdirSync(FRAMES, { recursive: true })
  await page.screenshot({ path: join(FRAMES, `${name}.png`), fullPage: true })
}

test('loads a link, watches a ?p2 link from player 2 and keeps the choice', async ({ page }) => {
  await open(page)
  await loadReplay(page, LINKED)
  await expect(status(page)).toHaveText(/^Loaded Gen 5 OU: .+\. Waiting for a dump\.$/)
  await expect(page.locator('#replay')).toHaveValue('')
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  const listed = await rows(page)
  expect(listed.length).toBeGreaterThan(0)
  await shot(page, 'linked')

  await loadReplay(page, `${showdownUrl(LINKED).replace(/\.json$/, '')}?p2&turn=12`)
  await expect(nearLine(page)).toHaveText(/^Near side: abc2158/)
  await expect(status(page)).toHaveText(/It plays from turn 12\. Waiting for a dump\.$/)
  // The link's turn stands in the field, and the steps rest until the game holds turn 1.
  await expect(page.getByRole('spinbutton', { name: 'Turn' })).toHaveValue('12')
  await expect(page.getByRole('button', { name: 'Next turn' })).toBeDisabled()
  await expect.poll(() => rows(page)).not.toEqual(listed)
  await shot(page, 'linked-p2')

  // The link's side was its own: a pick and a plain link follow the kept choice.
  await page.locator('#replay').selectOption(LINKED)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  await expect(status(page)).toHaveText('Waiting for a dump.')
  await expect(page.getByRole('spinbutton', { name: 'Turn' })).toHaveValue('')
  await page.getByRole('button', { name: 'Watch from the other side' }).click()
  await expect(nearLine(page)).toHaveText(/^Near side: abc2158/)
  await loadReplay(page, LINKED)
  await expect(status(page)).toHaveText(/^Loaded /)
  await expect(nearLine(page)).toHaveText(/^Near side: abc2158/)
})

test('says why a link does not load and keeps the replay shown', async ({ page }) => {
  await open(page)
  await page.locator('#replay').selectOption(LINKED)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)

  await loadReplay(page, NEWER)
  await expect(status(page)).toHaveText('This replay is a Gen 9 battle. Black 2 plays Gen 1 to 5.')
  await shot(page, 'refused')
  await loadReplay(page, MISSING)
  await expect(status(page)).toHaveText('Showdown has no replay with this ID.')
  await loadReplay(page, 'https://example.com/x')
  await expect(status(page)).toHaveText(/^"Replay link or ID" takes a replay ID/)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  await expect(page.locator('#replay')).toHaveValue(LINKED)
})

test('turns the form off once the file is picked, with the linked replay held', async ({
  page,
}) => {
  await open(page)
  await loadReplay(page, `${LINKED}?p2`)
  await expect(nearLine(page)).toHaveText(/^Near side: abc2158/)
  // A header of our own: the game's public code at its place, zeros elsewhere.
  const header = Buffer.alloc(HEADER_SIZE)
  header.write('IREO', GAME_CODE_OFFSET, 'ascii')
  await page.locator('#dump').setInputFiles({
    name: 'header.nds',
    mimeType: 'application/octet-stream',
    buffer: header,
  })
  await expect(page.locator('#dump')).toBeDisabled()
  await expect(page.getByLabel('Replay link or ID')).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Load' })).toBeDisabled()
  await expect(nearLine(page)).toHaveText(/^Near side: abc2158/)
})
