// The drop box and the two file fields of the Gen 5 page (#242), without a dump and without the
// emulator. What only a browser's own handling shows is here: the files are real ones on disk, so
// Chrome decides whether a second pick fires a change, and a drag goes through its own hit test,
// which also takes a folder. The Gen 5 dev server serves the page; it needs build/gen5/bw2.json and
// routine.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { type CDPSession, expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { REPO_DIR } from '../scripts/rom-paths.ts'
import { GAME_CODE_OFFSET, HEADER_SIZE } from '../src/gen5/nds-header.ts'
import { readReplay } from '../src/script/replay.ts'
import { downloadedFile } from '../src/script/saved-replay-testing.ts'

const SAVED = 'gen5ou-2718717830'
const OFFER = 'You can also drop a saved replay into this box.'
const UNREAD = 'The page could not read this file. Pick or drop one replay file, not a folder.'
const SAVE_REFUSED =
  'A replay plays from power-on with no save. Remove ?save= from the address to play one.'
const OVER = /(^| )file-over( |$)/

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

async function open(page: Page, query = ''): Promise<void> {
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/emulatorjs/data/loader.js', (route) => route.abort())
  await page.goto(`${origin}${query}`)
}

const status = (page: Page) => page.getByRole('status').filter({ visible: true })
const nearLine = (page: Page) => page.locator('#panel-near')
const box = (page: Page) => page.locator('#replay-drop')

async function pickExample(page: Page): Promise<void> {
  await page.locator('#replay').selectOption(SAVED)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
}

/** A header of our own on disk: the game's public code at its place, zeros elsewhere. */
function headerFile(path: string): string {
  const header = Buffer.alloc(HEADER_SIZE)
  header.write('IREO', GAME_CODE_OFFSET, 'ascii')
  writeFileSync(path, header)
  return path
}

function savedFile(path: string): string {
  const json = readFileSync(join(REPO_DIR, 'test', 'fixtures', 'replays', `${SAVED}.json`), 'utf8')
  writeFileSync(path, downloadedFile(readReplay(JSON.parse(json))))
  return path
}

interface Drag {
  /** Moves the file held from outside the browser over the middle of `selector`. */
  over: (selector: string) => Promise<void>
  drop: (selector: string) => Promise<void>
}

/** A drag of the file or folder at `path` from outside the browser. */
async function dragOf(page: Page, path: string): Promise<Drag> {
  const cdp: CDPSession = await page.context().newCDPSession(page)
  const data = { items: [], files: [path], dragOperationsMask: 1 }
  let entered = false
  const send = async (type: 'dragEnter' | 'dragOver' | 'drop', selector: string) => {
    const at = await page.locator(selector).boundingBox()
    if (at === null) throw new Error(`${selector} is not on the page`)
    const point = { x: at.x + at.width / 2, y: at.y + at.height / 2 }
    await cdp.send('Input.dispatchDragEvent', { type, ...point, data })
  }
  return {
    over: async (selector) => {
      if (!entered) await send('dragEnter', selector)
      entered = true
      await send('dragOver', selector)
    },
    drop: (selector) => send('drop', selector),
  }
}

test('picks the same game file again after a failed start', async ({ page }, info) => {
  await open(page, '?save=x')
  await pickExample(page)
  await page.evaluate(`(() => {
    window.picks = 0
    document.querySelector('#dump').addEventListener('change', () => { window.picks += 1 })
  })()`)
  const dump = headerFile(info.outputPath('header.nds'))
  await page.locator('#dump').setInputFiles(dump)
  await expect(status(page)).toHaveText(SAVE_REFUSED)
  await expect(page.locator('#dump')).toBeEnabled()
  await page.locator('#dump').setInputFiles(dump)
  await expect.poll(() => page.evaluate<number>('window.picks')).toBe(2)
  await expect(page.locator('#dump')).toHaveValue('')
})

test('gives a dropped folder a line of ours and keeps the replay shown', async ({ page }, info) => {
  await open(page)
  await pickExample(page)
  const folder = info.outputPath('a-folder')
  mkdirSync(folder)
  savedFile(join(folder, 'saved.html'))
  const drag = await dragOf(page, folder)
  await drag.over('#replay-drop')
  await drag.drop('#replay-drop')
  await expect(status(page)).toHaveText(UNREAD)
  await expect(box(page)).not.toHaveClass(OVER)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  await expect(page.locator('#replay')).toHaveValue(SAVED)
})

test('shows that a file hangs over the box, until it leaves or drops', async ({ page }, info) => {
  await open(page)
  const drag = await dragOf(page, savedFile(info.outputPath('saved.html')))
  await expect(box(page)).not.toHaveClass(OVER)
  await drag.over('#replay-drop')
  await expect(box(page)).toHaveClass(OVER)
  // A child of the box, and then the box's own ground again.
  await drag.over('#replay-drop label')
  await expect(box(page)).toHaveClass(OVER)
  await drag.over('#replay-drop')
  await expect(box(page)).toHaveClass(OVER)
  await drag.over('h1')
  await expect(box(page)).not.toHaveClass(OVER)
  await drag.over('#replay-drop')
  await expect(box(page)).toHaveClass(OVER)
  await drag.drop('#replay-drop')
  await expect(box(page)).not.toHaveClass(OVER)
  await expect(status(page)).toHaveText(/^Loaded Gen 5 OU: /)
})

test('rests with no offer and no mark once the dump is picked', async ({ page }, info) => {
  await open(page)
  await pickExample(page)
  await expect(page.getByText(OFFER)).toBeVisible()
  await page.locator('#dump').setInputFiles(headerFile(info.outputPath('header.nds')))
  await expect(page.locator('#replay-file')).toBeDisabled()
  await expect(page.getByText(OFFER)).toBeHidden()
  const drag = await dragOf(page, savedFile(info.outputPath('saved.html')))
  await drag.over('#replay-drop')
  await expect(box(page)).not.toHaveClass(OVER)
})
