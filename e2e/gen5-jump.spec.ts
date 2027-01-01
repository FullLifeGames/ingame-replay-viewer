// The Gen 5 page's jump to a turn (#223), without the dump and without the emulator: the panel's
// turn row, a link's turn in its field, a press before the game starts and the cover on the way to
// a turn. The header is our own, and EmulatorJS's loader is blocked, or answered by a stand-in that
// only reports the game's start, so no frame is drawn and no turn arrives. No state can be kept
// without a core, so the browser's storage is compared for what a press writes. With JUMP_FRAMES
// set to a folder, the spec writes the page there. The Gen 5 dev server serves the page; it needs
// build/gen5/bw2.json and routine.json.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { fakeCore, pickDump } from './gen5-fake-core.ts'
import { loadReplay, routeShowdown } from './showdown.ts'

const FRAMES = process.env.JUMP_FRAMES
/** A test replay of 20 turns. */
const REPLAY = 'gen5ou-2718717830'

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

/** The page with no game: the loader is blocked unless `core` puts the stand-in in its place. */
async function open(page: Page, core = false): Promise<void> {
  page.on('pageerror', (error) => errors.push(error.message))
  if (core) await fakeCore(page)
  else await page.route('**/emulatorjs/data/loader.js', (route) => route.abort())
  await routeShowdown(page, REPLAY)
  await page.goto(origin)
}

const status = (page: Page) => page.getByRole('status').filter({ visible: true })
const field = (page: Page) => page.getByRole('spinbutton', { name: 'Turn' })
/** The status line for 999 in the test replay, whose bubble the browser shows at the field. */
const NO_TURN_999 = /^Gen 5 OU: .+ ends in turn 20, so it has no turn 999\.$/

const go = (page: Page) => page.getByRole('button', { name: 'Go' })
const previous = (page: Page) => page.getByRole('button', { name: 'Previous turn' })
const next = (page: Page) => page.getByRole('button', { name: 'Next turn' })

/** True for a number that the browser refuses at the field, with its own bubble. */
const pastTheMax = (page: Page) =>
  page.evaluate<boolean>("document.querySelector('#turn').validity.rangeOverflow")

/** Everything the page could keep in the browser. The e2e compiles without the DOM types, so
 * what runs in the page is text. */
const stored = (page: Page) =>
  page.evaluate<string>(`(async () => JSON.stringify({
    local: Object.entries(localStorage),
    session: Object.entries(sessionStorage),
    databases: (await indexedDB.databases()).map((database) => database.name),
    caches: await caches.keys(),
  }))()`)

async function shot(page: Page, name: string): Promise<void> {
  if (FRAMES === undefined) return
  mkdirSync(FRAMES, { recursive: true })
  await page.screenshot({ path: join(FRAMES, `${name}.png`), fullPage: true })
}

test("rests the turn row until a replay is shown and takes a link's turn", async ({ page }) => {
  await open(page)
  // The panel is out of sight, and its row rests.
  await expect(page.locator('#beside')).toBeHidden()
  for (const id of ['#turn', '#go', '#previous-turn', '#next-turn']) {
    await expect(page.locator(id)).toBeDisabled()
  }

  await page.locator('#replay').selectOption(REPLAY)
  await expect(field(page)).toBeEnabled()
  await expect(go(page)).toBeEnabled()
  await expect(field(page)).toHaveValue('')
  // The steps count from a turn on screen, and none stands before the start.
  await expect(previous(page)).toBeDisabled()
  await expect(next(page)).toBeDisabled()

  await loadReplay(page, `${REPLAY}?turn=12`)
  await expect(field(page)).toHaveValue('12')
  await expect(status(page)).toHaveText(/It plays from turn 12\. Waiting for a dump\.$/)
  await loadReplay(page, `${REPLAY}?turn=999`)
  await expect(field(page)).toHaveValue('')
  await expect(status(page)).toHaveText(
    /It ends in turn 20, so it has no turn 999\. Waiting for a dump\.$/,
  )
})

test('answers a press of Go before the dump', async ({ page }) => {
  await open(page)
  await page.locator('#replay').selectOption(REPLAY)
  await field(page).fill('12')
  await go(page).click()
  await expect(status(page)).toHaveText(
    /^Picked Gen 5 OU: .+, from turn 12\. Pick your dump to play it\.$/,
  )
  await expect(field(page)).toHaveValue('12')
  // A turn past the end is answered at the field and on the status line.
  await expect(field(page)).toHaveAttribute('max', '20')
  await field(page).fill('999')
  await field(page).press('Enter')
  expect(await pastTheMax(page)).toBe(true)
  await expect(status(page)).toHaveText(NO_TURN_999)
})

test("covers the game on the way to a link's turn, and takes a newer one", async ({ page }) => {
  await open(page, true)
  await loadReplay(page, `${REPLAY}?turn=12`)
  await expect(field(page)).toHaveValue('12')
  await expect(page.locator('#cover')).toBeHidden()
  const before = await stored(page)

  await pickDump(page)
  await expect(status(page)).toHaveText(/^Running Gen 5 OU: .+ from turn 12\.$/)
  // The core gives no picture, so the cover is plain and says where the game goes.
  await expect(page.locator('#cover')).toBeVisible()
  // Full screen shows EmulatorJS's element alone, so the cover lies in it and fills it.
  await expect(page.locator('#game > #cover')).toBeVisible()
  expect(await page.locator('#cover').boundingBox()).toEqual(
    await page.locator('#game').boundingBox(),
  )
  await expect(page.locator('#cover-words')).toHaveText('Going to turn 12')
  await expect(page.locator('#panel-turn')).toHaveText('Going to turn 12')
  await expect(field(page)).toHaveValue('')
  await expect(previous(page)).toBeDisabled()
  await expect(next(page)).toBeDisabled()
  // The other side waits for the state at the park, which no core keeps here.
  await expect(page.locator('#flip')).toBeDisabled()
  await shot(page, 'covered')

  await field(page).fill('999')
  await go(page).click()
  expect(await pastTheMax(page)).toBe(true)
  await expect(status(page)).toHaveText(NO_TURN_999)
  await expect(page.locator('#cover-words')).toHaveText('Going to turn 12')
  await field(page).fill('5')
  await go(page).click()
  await expect(page.locator('#cover-words')).toHaveText('Going to turn 5')
  await expect(status(page)).toHaveText(/^Running Gen 5 OU: .+ from turn 5\.$/)
  await expect(field(page)).toHaveValue('')
  expect(await stored(page)).toBe(before)
})

test('leaves the focus in the turn field when the game starts', async ({ page }) => {
  await open(page, true)
  await page.locator('#replay').selectOption(REPLAY)
  // Turn 0 is the beginning, so the start leaves the number in the field.
  await field(page).fill('0')
  await pickDump(page)
  await expect(status(page)).toHaveText(/^Black 2 is running/)
  await expect(field(page)).toBeFocused()
  await page.keyboard.press('1')
  await expect(field(page)).toHaveValue('01')
  // A click into the game gives the game its focus.
  await page.locator('#game').click()
  await expect(page.locator('#game')).toBeFocused()
})

test('gives the game the focus at its start when no field holds it', async ({ page }) => {
  await open(page, true)
  await page.locator('#dump').focus()
  await pickDump(page)
  await expect(status(page)).toHaveText(/^Black 2 is running/)
  await expect(page.locator('#game')).toBeFocused()
})

/** A cover of its own on the page's element, with a picture, as a core would give one. The e2e
 * compiles without the DOM types, so what runs in the page is text. */
const PICTURE_COVER = `(async () => {
  const { cover } = await import('/cover.ts')
  const { coverView } = await import('/cover-view.ts')
  const canvas = Object.assign(document.createElement('canvas'), { width: 4, height: 6 })
  const context = canvas.getContext('2d')
  context.fillStyle = 'white'
  context.fillRect(0, 0, 4, 6)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve))
  const png = new Uint8Array(await blob.arrayBuffer())
  const gameManager = {
    Module: {},
    setFastForwardRatio() {},
    toggleFastForward() {},
  }
  const over = cover(coverView({
    emulator: () => ({ gameManager }),
    picture: () => Promise.resolve(png),
    sound: { hush() {}, restore() {} },
    capped: () => true,
    opened() {},
  }))
  // What the cover holds in the moment it comes up
  const element = document.querySelector('#cover')
  const up = new Promise((resolve) => {
    new MutationObserver((_records, watch) => {
      if (element.hidden) return
      watch.disconnect()
      const image = element.querySelector('img')
      resolve(image !== null && image.complete && image.naturalWidth === 4)
    }).observe(element, { attributeFilter: ['hidden'] })
  })
  await over.draw('Going to turn 4')
  return up
})()`

for (const colorScheme of ['light', 'dark'] as const) {
  test(`says where the game goes on a picture that stays, in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page, true)
    await page.locator('#replay').selectOption(REPLAY)
    await pickDump(page)
    await expect(status(page)).toHaveText(/^Black 2 is running/)
    // A cover that came up before its picture was decoded was black for that time (#273).
    expect(await page.evaluate(PICTURE_COVER)).toBe(true)
    await expect(page.locator('#cover')).toBeVisible()
    const image = page.locator('#cover img')
    expect(await image.boundingBox()).toEqual(await page.locator('#cover').boundingBox())
    const words = page.locator('#cover-words')
    await expect(words).toHaveText('')
    await expect(words).toHaveText('Going to turn 4', { timeout: 4000 })
    // Its own ground keeps it readable over a white picture as over a black one.
    await expect(words).toHaveCSS('color', 'rgb(255, 255, 255)')
    await expect(words).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.8)')
    await shot(page, `words-${colorScheme}`)
  })
}
