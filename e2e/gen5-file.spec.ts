// "Replay file" and its drop zone on the Gen 5 page (#220), without a dump and without the
// emulator: each saved file is built from a test fixture, and no drop may open a file in place of
// the page. Also the line that names the way back once the dump's pick holds the controls, the
// mark on the replay shown while the next one loads, and the scroll of a reload. With LINK_FRAMES
// set to a folder, the spec writes the page there. The Gen 5 dev server serves the page; it needs
// build/gen5/bw2.json and routine.json.
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { REPO_DIR } from '../scripts/rom-paths.ts'
import { BUILD_PREFIX } from '../src/gen5/build-files.ts'
import { GAME_CODE_OFFSET, HEADER_SIZE } from '../src/gen5/nds-header.ts'
import { readReplay } from '../src/script/replay.ts'
import { downloadedFile, jsonFile, replayPage } from '../src/script/saved-replay-testing.ts'
import { loadReplay, showdownUrl } from './showdown.ts'

const FRAMES = process.env.LINK_FRAMES
const SAVED = 'gen5ou-2718717830'
const NEWER = 'gen9ou-2719598518'
const LINKED = 'gen5randombattle-2732505880'
const HELD =
  'You can pick another replay once Black 2 begins this one. If the game runs without a replay, ' +
  'reload the page to pick one.'
const NO_REPLAY =
  'This file holds no Showdown replay. The viewer reads a replay saved with "Download replay", ' +
  "a saved replay page, a battle log, or a replay's JSON file."
const NOT_A_REPLAY =
  'This file holds no replay. If it is your Black 2 (USA) dump, pick it in the dump field.'
const REPLAY_AS_DUMP =
  'This file is a replay. Pick it at "Replay file", and your Black 2 (USA) dump in the dump field.'
const HEADER_REFUSED = 'The spike plays Black 2 (USA)'
const SAVE_REFUSED =
  'A replay plays from power-on with no save. Remove ?save= from the address to play one.'

const textOf = (id: string): string =>
  readFileSync(join(REPO_DIR, 'test', 'fixtures', 'replays', `${id}.json`), 'utf8')
const replayOf = (id: string) => readReplay(JSON.parse(textOf(id)))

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

interface Saved {
  readonly name: string
  readonly text: string
}

async function pickFile(page: Page, { name, text }: Saved, field = '#replay-file'): Promise<void> {
  await page
    .locator(field)
    .setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(text) })
}

// The e2e compiles without the DOM types, so what runs in the page is text.
async function dropFile(page: Page, { name, text }: Saved): Promise<void> {
  const file = `new File([${JSON.stringify(text)}], ${JSON.stringify(name)})`
  const dataTransfer = await page.evaluateHandle(
    `(() => { const data = new DataTransfer(); data.items.add(${file}); return data })()`,
  )
  await page.locator('#replay-drop').dispatchEvent('drop', { dataTransfer })
}

/** True when the page takes a drop of a file on `selector` from the browser. */
const takenFromBrowser = (page: Page, selector: string): Promise<boolean> =>
  page.evaluate<boolean>(`(() => {
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(new File(['x'], 'x'))
    const event = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer })
    document.querySelector(${JSON.stringify(selector)}).dispatchEvent(event)
    return event.defaultPrevented
  })()`)

/** A header of our own: the game's public code at its place, zeros elsewhere. */
async function pickDump(page: Page): Promise<void> {
  const header = Buffer.alloc(HEADER_SIZE)
  header.write('IREO', GAME_CODE_OFFSET, 'ascii')
  await page.locator('#dump').setInputFiles({
    name: 'header.nds',
    mimeType: 'application/octet-stream',
    buffer: header,
  })
}

async function shot(page: Page, name: string): Promise<void> {
  if (FRAMES === undefined) return
  mkdirSync(FRAMES, { recursive: true })
  await page.screenshot({ path: join(FRAMES, `${name}.png`), fullPage: true })
}

test('plays a picked and a dropped file as a link does', async ({ page }) => {
  await open(page)
  const saved = replayOf(SAVED)
  await pickFile(page, { name: 'saved.html', text: downloadedFile(saved) })
  await expect(status(page)).toHaveText(/^Loaded Gen 5 OU: .+\. Waiting for a dump\.$/)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  await expect(page.locator('#replay')).toHaveValue('')
  await expect(page.locator('#not-shown-rows li').first()).toBeVisible()
  await shot(page, 'file-picked')

  await dropFile(page, { name: 'random.json', text: jsonFile(replayOf(LINKED)) })
  await expect(status(page)).toHaveText(/^Loaded .*Random Battle: .+\. Waiting for a dump\.$/)
  await expect(nearLine(page)).not.toHaveText(/isolatedstar/)
  await dropFile(page, { name: 'Replay page.html', text: replayPage(saved) })
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
})

test('says why a file does not load and keeps the replay shown', async ({ page }) => {
  await open(page)
  await page.locator('#replay').selectOption(SAVED)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)

  await pickFile(page, { name: 'notes.txt', text: 'no replay' })
  await expect(status(page)).toHaveText(NO_REPLAY)
  await dropFile(page, { name: 'huge.html', text: ' '.repeat(5 * 1024 * 1024 + 1) })
  await expect(status(page)).toHaveText(
    /^huge\.html holds 5\.1 MB, and the viewer reads replay files up to 5 MB\./,
  )
  await pickFile(page, { name: 'gen9.json', text: jsonFile(replayOf(NEWER)) })
  await expect(status(page)).toHaveText('This replay is a Gen 9 battle. Black 2 plays Gen 1 to 5.')
  await dropFile(page, { name: 'my-dump.nds', text: 'POKEMON\u0000\u0000\u0000' })
  await expect(status(page)).toHaveText(NOT_A_REPLAY)
  await shot(page, 'file-dump-dropped')
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  await expect(page.locator('#replay')).toHaveValue(SAVED)

  await pickFile(page, { name: 'saved.html', text: downloadedFile(replayOf(SAVED)) }, '#dump')
  await expect(status(page)).toHaveText(REPLAY_AS_DUMP)
  await expect(page.locator('#dump')).toBeEnabled()
})

test('marks the replay shown while a link loads, and a newer file wins', async ({ page }) => {
  await open(page)
  let release: () => void = () => undefined
  const held = new Promise<void>((done) => {
    release = done
  })
  await page.route(showdownUrl(LINKED), async (route) => {
    await held
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: textOf(LINKED),
    })
  })
  await page.locator('#replay').selectOption(SAVED)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  await expect(page.locator('#panel-stale')).toBeHidden()

  await loadReplay(page, LINKED)
  await expect(page.locator('#panel-stale')).toBeVisible()
  await shot(page, 'loading-next')
  const answered = page.waitForResponse(showdownUrl(LINKED))
  await pickFile(page, { name: 'saved.html', text: downloadedFile(replayOf(SAVED)) })
  await expect(status(page)).toHaveText(/^Loaded Gen 5 OU: /)
  await expect(page.locator('#panel-stale')).toBeHidden()
  release()
  await (await answered).finished()
  // Time for the overtaken link to show itself, had the file not won: the button would then turn
  // the linked replay round, and the names would be its own.
  await page.waitForTimeout(1000)
  await page.getByRole('button', { name: 'Watch from the other side' }).click()
  await expect(nearLine(page)).toHaveText(/^Near side: abc2158/)
  await expect(status(page)).toHaveText(/^Loaded Gen 5 OU: /)
})

/** A route for the link to `LINKED` that answers only once the spec lets it go, with `status`. */
async function heldLink(page: Page, code: number): Promise<() => void> {
  let release: () => void = () => undefined
  const held = new Promise<void>((done) => {
    release = done
  })
  await page.route(showdownUrl(LINKED), async (route) => {
    await held
    await route.fulfill({
      status: code,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: code === 200 ? textOf(LINKED) : '',
    })
  })
  return () => {
    release()
  }
}

test('waits for the link in hand, and starts nothing when it fails', async ({ page }) => {
  await open(page)
  const release = await heldLink(page, 404)
  await loadReplay(page, LINKED)
  await pickDump(page)
  for (const id of ['#dump', '#replay', '#replay-input', '#replay-load', '#replay-file']) {
    await expect(page.locator(id)).toBeDisabled()
  }
  release()
  await expect(status(page)).toHaveText('Showdown has no replay with this ID.')
  await expect(page.getByText(HELD)).toBeHidden()
  await expect(page.locator('#dump')).toBeEnabled()
  await expect(page.locator('#dump')).toHaveValue('')
  await expect(page.locator('#replay-file')).toBeEnabled()
  // The same file again fires a pick, which starts the game with no replay.
  await pickDump(page)
  await expect(page.locator('#dump')).toBeDisabled()
  await expect(status(page)).toHaveText(/Starting the emulator\.$/)
})

test('does not wait for a link that a pick replaced', async ({ page }) => {
  await open(page)
  await heldLink(page, 200)
  await loadReplay(page, LINKED)
  await page.locator('#replay').selectOption(SAVED)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  await pickDump(page)
  await expect(status(page)).toHaveText(/Starting the emulator\.$/)
})

test('leaves a replay picked as the live dump to the header check', async ({ page }) => {
  // The build files wait for the refusal, so that they always arrive after it (#241).
  let release: () => void = () => undefined
  const held = new Promise<void>((done) => {
    release = done
  })
  await page.route(`**${BUILD_PREFIX}*`, async (route) => {
    await held
    await route.continue()
  })
  await open(page, '?live=1')
  await pickFile(page, { name: 'saved.html', text: downloadedFile(replayOf(SAVED)) }, '#dump')
  await expect(page.locator('#status')).toContainText(HEADER_REFUSED)
  release()
  await page.waitForFunction("window.gen5.live?.progress().phase === 'waiting'")
  await expect(page.locator('#status')).toContainText(HEADER_REFUSED)
})

test('keeps a file dropped on the game from the game', async ({ page }) => {
  await open(page)
  // A listener of the game's own, as EmulatorJS adds them, on its box and on a child.
  await page.evaluate(`(() => {
    const game = document.querySelector('#game')
    const child = game.appendChild(document.createElement('div'))
    child.id = 'game-child'
    window.heard = 0
    for (const at of [game, child]) at.addEventListener('drop', () => { window.heard += 1 })
  })()`)
  for (const at of ['#game', '#game-child']) expect(await takenFromBrowser(page, at)).toBe(true)
  expect(await page.evaluate<number>('window.heard')).toBe(0)
})

test('holds the file field with a line on the way back, and takes no drop', async ({ page }) => {
  await open(page)
  await page.locator('#replay').selectOption(SAVED)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  await expect(page.getByText(HELD)).toBeHidden()
  expect(await takenFromBrowser(page, 'body')).toBe(true)
  expect(await takenFromBrowser(page, '#dump')).toBe(false)

  await pickDump(page)
  await expect(page.locator('#dump')).toBeDisabled()
  await expect(page.getByText(HELD)).toBeVisible()
  // The button waits for the state at the park, which this page without a core never keeps.
  await expect(page.locator('#flip')).toBeDisabled()
  for (const id of ['#replay', '#replay-input', '#replay-load', '#replay-file']) {
    await expect(page.locator(id)).toBeDisabled()
    await expect(page.locator(id)).toHaveAttribute('aria-describedby', 'held-note')
  }
  // A drag meets what lies behind a field that is off.
  for (const id of ['#replay-file', '#dump']) {
    await expect(page.locator(id)).toHaveCSS('pointer-events', 'none')
  }
  await shot(page, 'held')
  const before = await status(page).textContent()
  await dropFile(page, { name: 'random.json', text: jsonFile(replayOf(LINKED)) })
  await expect(status(page)).toHaveText(before ?? '')
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  for (const at of ['body', '#game', '#replay-file', '#dump']) {
    expect(await takenFromBrowser(page, at)).toBe(true)
  }
})

test('takes the line off and frees the controls when a start fails', async ({ page }) => {
  await open(page, '?save=x')
  await page.locator('#replay').selectOption(SAVED)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  await pickDump(page)
  await expect(status(page)).toHaveText(SAVE_REFUSED)
  await expect(page.getByText(HELD)).toBeHidden()
  await expect(page.locator('#flip')).toBeEnabled()
  for (const id of ['#replay', '#replay-input', '#replay-load', '#replay-file']) {
    await expect(page.locator(id)).toBeEnabled()
    await expect(page.locator(id)).not.toHaveAttribute('aria-describedby', 'held-note')
  }
})

test('opens at the top after a reload, with the picker in sight', async ({ page }) => {
  await open(page)
  await page.locator('#replay').selectOption(SAVED)
  await expect(nearLine(page)).toHaveText(/^Near side: isolatedstar/)
  await page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
  expect(await page.evaluate<number>('scrollY')).toBeGreaterThan(0)

  await page.reload()
  await expect(page.locator('#replay')).toBeVisible()
  expect(await page.evaluate<string>('history.scrollRestoration')).toBe('manual')
  await expect(page.locator('#replay')).toBeInViewport()
  expect(await page.evaluate<number>('scrollY')).toBe(0)
})
