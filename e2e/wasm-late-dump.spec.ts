// A wrong file on the viewer (#165, W7-92), in Chromium. The wrong files are buffers of zeros
// made here, never a dump. A wrong file of US Emerald's size, picked just before the user's US
// Emerald, is refused only after the game began: its late answer leaves the running game's
// status line alone. That test reads the user's US Emerald by the build's rule and skips without
// it or without the module, as do the tests of Restart. Ten wrong files picked during the run
// leave the game playing on, and its sound has no more dry spells with a pick than without one,
// pair by pair (scripts/web-spell-pairs.ts, #201). Restart then plays the last dump that passed.
// Before any run, Restart after a wrong file refuses, as Start does. A file of another size is
// refused before the page reads a byte of it, so a large file of another game costs no read and
// no hash.
import { truncateSync, writeFileSync } from 'node:fs'

import { expect, type Page, test } from '@playwright/test'

import { loadBuildConfig } from '../scripts/rom-config.ts'
import { WASM_BUILD_STEPS } from '../scripts/wasm-link.ts'
import { judgeSpellPairs, type SpellPair } from '../scripts/web-spell-pairs.ts'
import { labelOf } from './page-text.ts'
import { guardRequests } from './requests.ts'
import { DUMP, missingForModule, report, status as runStatus, waitFor } from './wasm-hook.ts'

const SIZE = loadBuildConfig().baseRom.size
const DUMP_INPUT = 'Your US Emerald (stays in this tab)'
const REFUSAL = 'This file is not US Emerald. Pick your US Emerald dump.'
const FIRST_LABEL = labelOf('smogtours-gen3ou-994052')
const OTHER = 'smogtours-gen3ou-994086'

const zeros = (size: number) => ({
  name: 'not-emerald.gba',
  mimeType: 'application/octet-stream',
  buffer: Buffer.alloc(size),
})

// Holds the SHA1 of a buffer of zeros of US Emerald's size until the test releases it, and marks
// when the held hash settled plus 100 ms, after the page's answer to it ran. Other buffers, the
// user's dump among them, hash at once. The e2e's tsconfig knows no DOM, so the script is text.
const HOLD_ZEROS_HASH = `(() => {
  const digest = crypto.subtle.digest.bind(crypto.subtle)
  let release = () => undefined
  const released = new Promise((resolve) => { release = resolve })
  const state = { held: false, settled: false, release: () => release() }
  globalThis.irvLateDump = state
  const allZero = (data) => {
    const view = ArrayBuffer.isView(data)
      ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      : new Uint8Array(data)
    return view.every((byte) => byte === 0)
  }
  crypto.subtle.digest = async (algorithm, data) => {
    if (data.byteLength !== ${String(SIZE)} || !allZero(data)) return digest(algorithm, data)
    state.held = true
    await released
    const hash = await digest(algorithm, data)
    setTimeout(() => { state.settled = true }, 100)
    return hash
  }
})()`

// Counts each read of a file larger than US Emerald, by any of a Blob's readers.
const COUNT_LARGE_READS = `(() => {
  const counts = { large: 0 }
  globalThis.irvLargeReads = counts
  for (const name of ['arrayBuffer', 'bytes', 'stream', 'text']) {
    const read = Blob.prototype[name]
    if (read === undefined) continue
    Blob.prototype[name] = function (...args) {
      if (this.size > ${String(SIZE)}) counts.large += 1
      return read.apply(this, args)
    }
  }
})()`

type Hooked = typeof globalThis & {
  irvLateDump: { held: boolean; settled: boolean; release(): void }
  irvLargeReads: { large: number }
}

test("a wrong file's late refusal leaves the running game's status line alone", async ({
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
  await page.addInitScript(HOLD_ZEROS_HASH)
  await page.goto('/')
  await page.getByLabel('1x').check()
  const status = page.getByRole('status')

  await page.getByLabel(DUMP_INPUT).setInputFiles(zeros(SIZE))
  await page.waitForFunction(() => (globalThis as Hooked).irvLateDump.held)
  await page.getByLabel(DUMP_INPUT).setInputFiles(DUMP)
  await expect(status).toHaveText(/^Your dump is US Emerald/, { timeout: 180_000 })
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(status).toHaveText(`Running ${FIRST_LABEL}.`, { timeout: 60_000 })
  const before = await waitFor(page, (run) => run.frame >= 60, 60_000)

  // The wrong file's hash ends now, while the game plays: its refusal writes no line.
  await page.evaluate(() => {
    ;(globalThis as Hooked).irvLateDump.release()
  })
  await page.waitForFunction(() => (globalThis as Hooked).irvLateDump.settled)
  await expect(status).toHaveText(`Running ${FIRST_LABEL}.`, { timeout: 1_000 })
  const after = await waitFor(page, (run) => run.frame > before.frame + 60, 60_000)
  expect(after.runs).toEqual(before.runs)
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})

/** The pairs of stretches with and without a pick, and the least length of a stretch. */
const PAIRS = 10
const STRETCH_MS = 2_000

/** The dry spells of a stretch in which `act` runs, and how long it took. */
async function spellsDuring(page: Page, length: number, act: () => Promise<void>) {
  const before = await waitFor(page, () => true, 1_000)
  const start = performance.now()
  await act()
  await page.waitForTimeout(Math.max(0, length - (performance.now() - start)))
  const after = await waitFor(page, () => true, 1_000)
  expect(after.frame).toBeGreaterThan(before.frame)
  expect(after.audio.state).toBe('running')
  return { spells: after.audio.underruns - before.audio.underruns, ms: performance.now() - start }
}

/**
 * Picks each of `files` while the game plays and waits for its refusal, each beside a stretch as
 * long without a pick. The two change places from pair to pair, so a load that grows or falls
 * favours neither.
 */
async function pickInPairs(page: Page, files: readonly string[]): Promise<SpellPair[]> {
  const pairs: SpellPair[] = []
  let length = STRETCH_MS
  const picked = async (file: string) => {
    const { spells, ms } = await spellsDuring(page, length, async () => {
      // The pick clears the refusal before it, so the line that follows is this file's own.
      await page.getByLabel(DUMP_INPUT).setInputFiles(file)
      await expect(page.getByRole('status')).toHaveText(REFUSAL, { timeout: 60_000 })
    })
    // A refusal that takes longer than a stretch on a loaded machine makes the next ones as long.
    length = Math.max(length, ms)
    return spells
  }
  const alone = async () => (await spellsDuring(page, length, () => Promise.resolve())).spells
  for (const [index, file] of files.entries()) {
    if (index % 2 === 0) {
      const pick = await picked(file)
      pairs.push({ pick, control: await alone() })
    } else {
      const control = await alone()
      pairs.push({ pick: await picked(file), control })
    }
  }
  return pairs
}

// The tester's finding 1 of #165: Restart after a refused pick showed the refusal again and
// played nothing; it restarts the run with the dump that passed, as the mGBA page does. The
// review's U3: the refusal of a file of US Emerald's size, read and hashed during the run, opens no
// gap in the sound. The machine's own gaps fall on a stretch without a pick as often (#201).
test('a wrong file picked during the run leaves the game playing, and Restart plays the dump that passed', async ({
  page,
  baseURL,
}, testInfo) => {
  const missing = missingForModule()
  test.skip(
    missing.length > 0,
    `missing ${missing.join(', ')}; run ${WASM_BUILD_STEPS}, or set IRV_BASE_ROM`,
  )
  test.setTimeout(300_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const requests = await guardRequests(page, baseURL)
  await page.goto('/')
  await page.getByLabel('1x').check()
  const status = page.getByRole('status')

  await page.getByLabel(DUMP_INPUT).setInputFiles(DUMP)
  await expect(status).toHaveText(/^Your dump is US Emerald/, { timeout: 180_000 })
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(status).toHaveText(`Running ${FIRST_LABEL}.`, { timeout: 60_000 })
  // Three seconds in, past the start, whose sound fills the ring first.
  const before = await waitFor(page, (run) => run.frame >= 180, 60_000)

  // Files on disk, as a visitor picks them: a buffer would travel to the page through the test's
  // own channel and cost the page's main thread a copy that no pick costs. Each has a name of its
  // own, since the browser fires no change for the file that is picked already.
  const wrong = Array.from({ length: PAIRS }, (_, index) => {
    const path = testInfo.outputPath(`not-emerald-${String(index)}.gba`)
    writeFileSync(path, '')
    truncateSync(path, SIZE)
    return path
  })
  const pairs = await pickInPairs(page, wrong)
  const spells = judgeSpellPairs(pairs)
  report({ stream: 'smogtours-gen3ou-994052', spells: spells.line })
  expect(spells.passes, spells.line).toBe(true)
  await page.getByRole('button', { name: 'Restart' }).click()
  await expect(status).toHaveText(`Running ${FIRST_LABEL}.`, { timeout: 60_000 })
  const after = await waitFor(page, (run) => run.runs.started > before.runs.started, 60_000)
  expect(after.runs.started).toBe(before.runs.started + 1)
  expect(after.runs.live).toBe(1)
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})

// The review's U4: before any run, Restart played the dump that passed where Start refused.
test('Restart before any run refuses after a wrong file, as Start does', async ({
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
  await page.goto('/')
  const status = page.getByRole('status')

  await page.getByLabel(DUMP_INPUT).setInputFiles(DUMP)
  await expect(status).toHaveText(/^Your dump is US Emerald/, { timeout: 180_000 })
  await page.getByLabel(DUMP_INPUT).setInputFiles(zeros(SIZE))
  await expect(status).toHaveText(REFUSAL, { timeout: 60_000 })
  // A pick of another replay changes the line, so the refusal that follows is Restart's own.
  await page.locator('#test-replay').selectOption(OTHER)
  await expect(status).toHaveText(`Picked ${labelOf(OTHER)}. Press Start to play it.`)
  await page.getByRole('button', { name: 'Restart' }).click()
  await expect(status).toHaveText(REFUSAL, { timeout: 60_000 })
  expect(await runStatus(page)).toBeUndefined()
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})

test('a file of another size is refused before the page reads a byte of it', async ({
  page,
  baseURL,
}, testInfo) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const requests = await guardRequests(page, baseURL)
  await page.addInitScript(COUNT_LARGE_READS)
  await page.goto('/')

  // Playwright hands over a buffer of at most 50 MB, so the large file of zeros is a file.
  const large = testInfo.outputPath('not-emerald.gba')
  writeFileSync(large, '')
  truncateSync(large, 4 * SIZE)
  await page.getByLabel(DUMP_INPUT).setInputFiles(large)
  await expect(page.getByRole('status')).toHaveText(REFUSAL, { timeout: 60_000 })
  expect(await page.evaluate(() => (globalThis as Hooked).irvLargeReads.large)).toBe(0)
  await expect(page.locator('#status-detail')).toContainText(
    `its size is ${String(4 * SIZE)} bytes, US Emerald's is ${String(SIZE)} bytes`,
  )
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})
