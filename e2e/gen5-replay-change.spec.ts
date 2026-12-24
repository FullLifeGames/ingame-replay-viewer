// Another replay on the Gen 5 page without a reload (#242). Without the dump: a game that started
// with no replay gives the choice of one not back, and a line says so. With the dump at GEN5_DUMP
// the first test plays one replay to turn 1 in Black 2, picks a second one in the picker and reads
// its names and its turn 1 on the same page. That one runs on the build machine alone (ADR 0002);
// it writes no picture. The Gen 5 dev server serves the page; it needs build/gen5/bw2.json and
// routine.json.
import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { CHROMIUM_ARGS, PAGE_HOST } from '../scripts/gen5-shot-browser.ts'
import { fakeCore, pickDump } from './gen5-fake-core.ts'
import { guardRequests } from './requests.ts'

const DUMP = process.env.GEN5_DUMP
const FIRST = 'gen5ou-2718717830'
const SECOND = 'gen3ou-2718507084'
const HELD =
  'You can pick another replay once Black 2 begins this one. If the game runs without a replay, ' +
  'reload the page to pick one.'
const CHOICE = ['#replay', '#replay-input', '#replay-load', '#replay-file']
/** The boot, the entry and the opening on the build machine's slow cores. */
const TURN_ONE_MS = 6 * 60_000

let gen5: ViteDevServer
let origin = ''
const errors: string[] = []

test.use({ viewport: { width: 1280, height: 800 }, launchOptions: { args: CHROMIUM_ARGS } })

test.beforeAll(async () => {
  gen5 = await startGen5Server()
  // Under "localhost" and 127.0.0.1 EmulatorJS would ask its CDN for a newer version.
  const url = new URL(gen5.resolvedUrls?.local[0] ?? '')
  url.hostname = PAGE_HOST
  origin = url.href
})

test.afterAll(async () => {
  await gen5.close()
})

test.afterEach(() => {
  expect(errors.splice(0)).toEqual([])
})

/** EmulatorJS asks for a screen lock once the game runs, which a browser without a window refuses. */
const NO_SCREEN_LOCK = 'Wake Lock permission request denied'

async function open(page: Page): Promise<void> {
  page.on('pageerror', ({ message }) => {
    if (message !== NO_SCREEN_LOCK) errors.push(message)
  })
  await page.goto(origin)
}

/** Waits until the replay `id` stands at turn 1; a stop on the way fails with its sentence. */
async function standsAtTurnOne(page: Page, id: string): Promise<void> {
  await page.waitForFunction(
    `(() => {
      const at = window.gen5.replay()
      return at?.phase === 'failed' || (at?.replay === ${JSON.stringify(id)} && at.stands === true)
    })()`,
    null,
    { timeout: TURN_ONE_MS, polling: 500 },
  )
  const at = await page.evaluate<unknown>('window.gen5.replay()')
  expect(at).toMatchObject({ replay: id, stands: true })
  await expect(page.locator('#panel-turn')).toHaveText('Turn 1')
}

test('keeps the choice closed in a game that started without a replay', async ({ page }) => {
  await fakeCore(page)
  await open(page)
  await expect(page.getByText(HELD)).toBeHidden()
  await pickDump(page)
  await page.waitForFunction('window.gen5.started()')
  await expect(page.getByText(HELD)).toBeVisible()
  for (const id of [...CHOICE, '#flip', '#dump']) await expect(page.locator(id)).toBeDisabled()
})

test('plays a second replay without a page load', async ({ page }) => {
  test.skip(DUMP === undefined, 'needs the Black 2 dump at GEN5_DUMP')
  test.setTimeout(2 * TURN_ONE_MS + 60_000)
  const asked = await guardRequests(page, origin)
  await open(page)
  await page.locator('#replay').selectOption(FIRST)
  await expect(page.locator('#panel-near')).toHaveText(/^Near side: isolatedstar/)
  await page.locator('#dump').setInputFiles(DUMP ?? '')
  await standsAtTurnOne(page, FIRST)

  for (const id of CHOICE) await expect(page.locator(id)).toBeEnabled()
  await expect(page.getByText(HELD)).toBeHidden()
  await expect(page.locator('#dump')).toBeDisabled()
  await expect(page.locator('#replay option').first()).toBeDisabled()
  // A page load would take this away.
  await page.evaluate('window.sameTab = true')

  await page.locator('#replay').selectOption(SECOND)
  await expect(page.locator('#panel-near')).toHaveText(/^Near side: second children/)
  await expect(page.locator('#panel-far')).toHaveText(/^Far side: nya420/)
  await expect(page.locator('#status')).toHaveText(/^Running Gen 3 OU: /)
  await standsAtTurnOne(page, SECOND)
  await expect(page.locator('#panel-near')).toHaveText(/^Near side: second children/)
  await expect(page.locator('#replay')).toHaveValue(SECOND)
  expect(await page.evaluate<boolean>('window.sameTab')).toBe(true)
  expect(asked.filter((line) => !line.startsWith('GET data:'))).toEqual([])
})
