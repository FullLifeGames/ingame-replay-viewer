// The viewer after the game stopped (#200), in full Chromium. The test routes the glue so that the
// module reads past its memory at frame 300: a real trap, the browser's own words. Headless
// Chromium's shell takes the whole tab down at such a trap (probe of 13.12.2026: "Target crashed"),
// so this file runs in the full browser; the other files stay in the shell.
import { expect, type Page, test } from '@playwright/test'

import { ISOLATION } from '../scripts/gen5-files.ts'
import { WASM_BUILD_STEPS } from '../scripts/wasm-link.ts'
import { WASM_FILES } from '../src/web/wasm/files.ts'
import { COUNTS, detailText, labelOf } from './page-text.ts'
import { guardRequests } from './requests.ts'
import { DUMP, missingForModule } from './wasm-hook.ts'

test.use({ channel: 'chromium' })

const FIRST = 'smogtours-gen3ou-994052'
const OTHER = 'smogtours-gen3ou-994086'
const TRAP_FRAME = 300

/** A module of ours with one export, `trap`, that reads past its one page of memory. */
const TRAP_MODULE = [
  0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 3, 2, 1, 0, 5, 3, 1, 0, 1, 7, 8, 1, 4, 0x74,
  0x72, 0x61, 0x70, 0, 0, 0x0a, 0x0e, 1, 0x0c, 0, 0x41, 0x80, 0x80, 0x80, 0x80, 1, 0x28, 2, 0, 0x1a,
  0x0b,
]

/** The glue's last words, which the route replaces; a new Emscripten fails the test by name. */
const GLUE_EXPORT = 'export default Module;'

/** The glue with a factory that calls `trap` from the frame hook at frame `TRAP_FRAME`. */
function trappingGlue(glue: string): string {
  const wrapped = `
const original = Module
const trap = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([${TRAP_MODULE.join()}]))).exports.trap
export default (arg) => {
  let frames = 0
  const hook = arg.irvFrame
  return original({ ...arg, irvFrame: (pixels) => { hook(pixels); if (++frames === ${String(TRAP_FRAME)}) trap() } })
}`
  expect(glue, 'the glue ends with its default export').toContain(GLUE_EXPORT)
  return glue.replace(GLUE_EXPORT, wrapped)
}

/** Routes the module's glue through the trap; the returned call puts the real glue back. */
async function routeTrap(page: Page): Promise<() => Promise<void>> {
  const pattern = `**/${WASM_FILES.glue}`
  // A worker imports the glue, so the route sits on the context.
  await page.context().route(pattern, async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      body: trappingGlue(await response.text()),
      headers: { ...response.headers(), ...ISOLATION },
    })
  })
  return () => page.context().unroute(pattern)
}

/** Starts the first replay, picks the other while it runs, and waits for the stop (the callback's refresh). */
async function pickDuringRun(page: Page, stoppedCounts: string): Promise<void> {
  const status = page.getByRole('status')
  await page.locator('#test-replay').selectOption(FIRST)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(status).toHaveText(`Running ${labelOf(FIRST)}.`, { timeout: 60_000 })
  await page.locator('#test-replay').selectOption(OTHER)
  await expect(page.locator('#replay-summary')).toHaveText(labelOf(OTHER))
  await expect(status).toHaveText(
    'The game stopped during this replay. Report it with the link below.',
    { timeout: 60_000 },
  )
  await expect(page.locator('#replay-detail')).not.toHaveText(stoppedCounts)
  await expect(page.locator('#replay-detail')).toHaveText(COUNTS)
  await expect(page.locator('#progress')).toHaveText('')
}

test('a stopped game leaves Pause off, and a new pick shows its own counts', async ({
  page,
  baseURL,
}) => {
  const missing = missingForModule()
  test.skip(
    missing.length > 0,
    `missing ${missing.join(', ')}; run ${WASM_BUILD_STEPS}, or set IRV_BASE_ROM`,
  )
  test.setTimeout(300_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const requests = await guardRequests(page, baseURL)
  const unroute = await routeTrap(page)
  await page.goto('/')
  await page.getByLabel('1x').check()
  await page.getByLabel('Your US Emerald (stays in this tab)').setInputFiles(DUMP)
  await expect(page.getByRole('status')).toHaveText(/^Your dump is US Emerald/, {
    timeout: 180_000,
  })
  const pause = page.locator('#pause')
  const status = page.getByRole('status')
  let counts = ''

  await test.step('the game plays, then stops at its trap', async () => {
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(status).toHaveText(`Running ${labelOf(FIRST)}.`, { timeout: 60_000 })
    await expect(pause).toBeEnabled()
    await expect(status).toHaveText(
      'The game stopped during this replay. Report it with the link below.',
      { timeout: 60_000 },
    )
    await expect(page.locator('#status-detail')).toContainText('The game stopped: ')
    await expect(page.locator('#status-detail')).toContainText('memory access out of bounds')
    await expect(pause).toBeDisabled()
    await expect(pause).toHaveText('Pause')
    counts = await detailText(page, 'replay-detail')
    expect(counts).toMatch(COUNTS)
  })

  await test.step('a new pick shows its own counts and no progress of the stopped run', async () => {
    await page.locator('#test-replay').selectOption(OTHER)
    await expect(page.locator('#replay-summary')).toHaveText(labelOf(OTHER))
    await expect(page.locator('#replay-detail')).not.toHaveText(counts)
    await expect(page.locator('#replay-detail')).toHaveText(COUNTS)
    await expect(page.locator('#progress')).toHaveText('')
  })

  await test.step('a pick during the run gives its counts when the game stops', async () => {
    await pickDuringRun(page, counts)
  })

  await test.step('with the glue back, Start plays the pick', async () => {
    await unroute()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(status).toHaveText(`Running ${labelOf(OTHER)}.`, { timeout: 60_000 })
    await expect(page.locator('#progress')).toHaveText(/^Frame /, { timeout: 30_000 })
    await expect(pause).toBeEnabled()
  })

  expect(errors).toEqual([])
  expect(requests).toEqual([])
})
