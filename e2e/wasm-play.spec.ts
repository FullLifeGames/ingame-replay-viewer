// The viewer at / in Chromium (#35, plan B5). It reads the user's US Emerald by the
// build's rule and skips without it or without the build outputs. It plays the hand-made battle
// at 1x, switches it to 2x and back while it runs (#50), plays a short window of 994052 at 1x and
// at 2x (#43), and plays 994052 at fast. It reads the run's status through the page's test hook
// (wasm-hook.ts) and checks the pace at 1x and 2x on both streams: the page's own, from the log of
// its asks (asks.ts), and the game's, which the time its worker waited for a core can excuse (the
// kernel's account, scripts/web-sched.ts). Its report line names both paces and the load
// (scripts/web-pace.ts, #130, #166, #201). The game's sound plays at 1x
// and 2x and stays silent at fast; the test counts the samples that pass the audio ring and
// measures their loudness. A second Start press during the build, which a route holds open until
// the press, finds Start disabled, so one run starts, and at END the page leaves fast for 1x. A
// second test measures mGBA on the emulator page at fast-forward, for the write-up's speed
// comparison (B7). A third switches the hand-made battle from fast to 1x with the main thread
// held, and the game stops at the frame of the switch (#104). The frames and the sound come from
// the dump, so only numbers leave the tests.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test, type Page } from '@playwright/test'

import { OUTPUT_NAMES } from '../scripts/rom-outputs.ts'
import { buildPaths } from '../scripts/rom-paths.ts'
import { WASM_BUILD_STEPS } from '../scripts/wasm-link.ts'
import { watchAsks } from './asks.ts'
import { frame } from './frames.ts'
import { labelOf, startsWith } from './page-text.ts'
import {
  DUMP,
  finished,
  HAND_MADE,
  handMadeBytes,
  holdBuild,
  measure,
  missingForModule,
  playStream,
  report,
  SLOT,
  status,
} from './wasm-hook.ts'

const FIRST = 'smogtours-gen3ou-994052'
/** The viewer's line at 994052's END, which names the replay by its label (#90). */
const FIRST_ENDED = `Played ${labelOf(FIRST)} to the end of the battle.`
const ROM_PATCH = join(buildPaths().outDir, OUTPUT_NAMES.patch)
/** mGBA's fast-forward multipliers the probe runs 994052 at, one window each. */
const MULTIPLIERS = [1, 16, 64, 256]
const WINDOW_MS = 10_000
// The emulator page keeps mGBA's module to itself. The probe wraps the package's default export
// as the browser loads it, so the test reaches the module the page made; the page stays as it is.
const EXPOSE_CORE =
  'const irvExposeCore=async(options)=>{const core=await mGBA(options);' +
  'globalThis.irvMgbaCore=core;return core};export default irvExposeCore;'

// The hand-made battle at 1x through the test hook: the tick rule's pace, the sound's pace into
// the ring and out to the worklet, and its loudness during the battle's music.
async function startHandMade(page: Page, bytes: number[]): Promise<void> {
  await playStream(page, HAND_MADE, bytes)
  const { read, written, sound } = await measure(page, HAND_MADE, '1x', 1)
  expect((await frame(page)).colours).toBeGreaterThan(1)
  expect(sound.silence).toBeUndefined()
  // #47: a phone has no developer tools, so the progress line gives the sound's counts.
  await expect(page.locator('#progress')).toHaveText(
    /turn \d+\. The page skipped \d+ sound samples? and ran out of sound \d+ times?\.$/,
  )
  // The worker's pace is the page's; the worklet's follows the audio clock of headless Chromium,
  // so its numbers are reported, and only a stalled or far slower read fails the test.
  expect(read).toBeGreaterThan(0)
  expect(read).toBeGreaterThanOrEqual(0.9 * written)
}

// #50: the speed changes while the battle runs, with no Restart. At 2x the pace doubles and the
// sound fills the ring as in the Restart step; back at 1x both return to the game's own pace.
async function switchWhileRunning(page: Page): Promise<void> {
  const before = (await status(page))?.runs
  await page.getByLabel('2x').check()
  await measure(page, HAND_MADE, '2x, switched while running', 2)
  await page.getByLabel('1x').check()
  await measure(page, HAND_MADE, '1x, switched back', 1)
  const now = await status(page)
  expect(now?.runs).toEqual(before)
  expect(now?.speed).toBe('1x')
  expect(now?.finished).toBe(false)
}

// END of the hand-made battle with its status line, which still holds while the outro plays.
async function handMadeEnd(page: Page): Promise<void> {
  const end = await finished(page, 240_000)
  await expect(page.getByRole('status')).toHaveText(`Played ${HAND_MADE} to the end of the battle.`)
  const seconds = (end.finishedMs ?? 0) / 1000
  report({ stream: HAND_MADE, speed: '1x with 2x between', toEnd: end.finishedAt, seconds })
  const { overruns, skipped, underruns, state, rate: sampleRate } = end.audio
  report({ stream: HAND_MADE, overruns, skipped, underruns, rate: sampleRate ?? 0 })
  expect(end.done).toBe(end.total)
  expect(state).toBe('running')
}

// Restart at 2x: twice the 1x pace and the same sound into the ring, then END. With two frame
// buffers (#48) the page copies one while the worker widens the other.
async function restartAt2x(page: Page): Promise<void> {
  const line = page.getByRole('status')
  await page.getByLabel('2x').check()
  await page.getByRole('button', { name: 'Restart' }).click()
  await expect(line).toHaveText(new RegExp(`^Running ${HAND_MADE}`))
  await measure(page, HAND_MADE, '2x', 2)
  const end = await finished(page, 180_000)
  await expect(line).toHaveText(`Played ${HAND_MADE} to the end of the battle.`)
  const seconds = (end.finishedMs ?? 0) / 1000
  report({ stream: HAND_MADE, speed: '2x', toEnd: end.finishedAt, seconds })
  expect(end.done).toBe(end.total)
  expect((await status(page))?.speed).toBe('2x')
}

// Starts the picked test replay and waits until its run replaced the one before.
async function startFirst(page: Page): Promise<void> {
  await expect(page.getByLabel('Example replay')).toHaveValue(FIRST)
  const before = (await status(page))?.runs.started ?? 0
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect
    .poll(async () => (await status(page))?.runs.started, { timeout: 60_000, intervals: [500] })
    .toBe(before + 1)
  await expect(page.getByRole('status')).toHaveText(startsWith(`Running ${labelOf(FIRST)}.`))
}

// #43: 994052 plays with its sound at 1x and at 2x too, a short window of each; the switch comes
// while it runs. The fast step after it starts the replay again from its start.
async function firstWithSound(page: Page): Promise<void> {
  await page.getByLabel('1x').check()
  await startFirst(page)
  const { sound } = await measure(page, FIRST, '1x', 1)
  expect(sound.silence).toBeUndefined()
  await page.getByLabel('2x').check()
  await measure(page, FIRST, '2x, switched while running', 2)
  expect((await status(page))?.finished).toBe(false)
}

// The build starts with the dump's pick and must not end before the second press: under load it
// once did, and the press found Start enabled (#130). The route holds the build's fetch of the
// patch until the press.
async function pressDuringBuild(page: Page): Promise<void> {
  const releaseBuild = await holdBuild(page)
  await page.getByLabel('Your US Emerald (stays in this tab)').setInputFiles(DUMP)
  const start = page.getByRole('button', { name: 'Start', exact: true })
  await start.click()
  // In one call, so the run cannot begin between the look and the press. A click on a disabled
  // button does nothing, as a visitor's does.
  const disabledAtPress = await start.evaluate((button: { disabled: boolean; click(): void }) => {
    const disabled = button.disabled
    button.click()
    return disabled
  })
  releaseBuild()
  expect(disabledAtPress).toBe(true)
  // The status line may end on the build's line, which comes at the same moment.
  await expect
    .poll(async () => (await status(page))?.runs, { timeout: 180_000, intervals: [1000] })
    .toEqual({ started: 1, live: 1 })
  await expect(start).toBeEnabled()
}

test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } })

test('the viewer plays hand-made and 994052 at 1x and 2x, switches the speed while they run, and 994052 at fast', async ({
  page,
}) => {
  const missing = missingForModule()
  test.skip(
    missing.length > 0,
    `missing ${missing.join(', ')}; run ${WASM_BUILD_STEPS}, or set IRV_BASE_ROM`,
  )
  test.setTimeout(900_000)
  // The test hook starts the hand-made battle without a click, so the page may open its audio.
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const handMade = await handMadeBytes()
  await watchAsks(page)

  await page.goto('/')
  expect(await page.evaluate('[isSecureContext, crossOriginIsolated]')).toEqual([true, true])
  await test.step('a second Start press during the build finds Start disabled, and one run starts', async () => {
    await pressDuringBuild(page)
  })

  await test.step('the hand-made battle runs at 1x, with its sound', async () => {
    await startHandMade(page, handMade)
  })

  await test.step('2x and back to 1x while it runs, with no Restart', async () => {
    await switchWhileRunning(page)
  })

  await test.step('the hand-made battle reaches END', async () => {
    await handMadeEnd(page)
  })

  await test.step('Restart at 2x plays twice as fast and reaches END', async () => {
    await restartAt2x(page)
  })

  await test.step('994052 runs at 1x and 2x, with its sound', async () => {
    await firstWithSound(page)
  })

  await test.step('994052 reaches END at fast', async () => {
    await page.getByLabel('Fast').check()
    await startFirst(page)
    const end = await finished(page, 600_000)
    const seconds = (end.finishedMs ?? 0) / 1000
    const fps = Math.round(end.finishedAt / seconds)
    report({ stream: FIRST, speed: 'fast', toEnd: end.finishedAt, seconds, fps })
    expect(end.done).toBe(end.total)
    expect(end.audio.writtenToEnd).toBe(0)
    await expect(page.getByRole('status')).toHaveText(FIRST_ENDED)
    // After END the page leaves fast for 1x, so the game plays on without a core at full load.
    await expect(page.getByLabel('1x')).toBeChecked()
    expect((await status(page))?.speed).toBe('1x')
  })

  expect((await status(page))?.runs.live).toBe(1)
  expect(errors).toEqual([])
})

interface Core {
  setFastForwardMultiplier(multiplier: number): void
  getFastForwardMultiplier(): number
  addCoreCallbacks(callbacks: Record<string, () => void>): void
}
type Probe = typeof globalThis & { irvMgbaCore: Core; irvFrames: number; irvCrashed: boolean }

// Frames per second over WINDOW_MS at `multiplier`, counted by mGBA's end-of-frame callback.
async function mgbaRate(page: Page, multiplier: number) {
  return page.evaluate(
    async ([factor, ms]) => {
      const probe = globalThis as Probe
      probe.irvMgbaCore.setFastForwardMultiplier(factor)
      await new Promise((done) => setTimeout(done, 2_000))
      const [frames, start] = [probe.irvFrames, performance.now()]
      await new Promise((done) => setTimeout(done, ms))
      const fps = ((probe.irvFrames - frames) * 1000) / (performance.now() - start)
      return { multiplier: probe.irvMgbaCore.getFastForwardMultiplier(), fps }
    },
    [multiplier, WINDOW_MS] as const,
  )
}

test('mGBA on the emulator page plays 994052 at fast-forward (B7 measurement)', async ({
  page,
  context,
}) => {
  const missing = [DUMP, ROM_PATCH, SLOT].filter((path) => !existsSync(path))
  test.skip(missing.length > 0, `missing ${missing.join(', ')}; run npm run rom:build`)
  test.setTimeout(300_000)
  await context.route(/\/mgba\.js(\?.*)?$/, async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace('export default mGBA;', EXPOSE_CORE)
    const headers = { ...response.headers() }
    delete headers['content-length']
    await route.fulfill({ response, body, headers })
  })
  const { romSha1 } = JSON.parse(readFileSync(SLOT, 'utf8')) as { romSha1: string }

  await page.goto('/emulator.html')
  const line = page.getByRole('status')
  await page.getByLabel('Your US Emerald (stays in this tab)').setInputFiles(DUMP)
  await expect(line).toHaveText(/^Your dump is US Emerald, and the page patched it\./, {
    timeout: 90_000,
  })
  await expect(page.locator('#status-detail')).toHaveText(`The patched ROM's SHA1 is ${romSha1}.`)
  await expect(page.getByLabel('Example replay')).toHaveValue(FIRST)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(line).toHaveText(`Started ${labelOf(FIRST)}.`, { timeout: 60_000 })
  await page.evaluate(() => {
    const probe = globalThis as Probe
    probe.irvFrames = 0
    probe.irvCrashed = false
    probe.irvMgbaCore.addCoreCallbacks({
      videoFrameEndedCallback: () => (probe.irvFrames += 1),
      coreCrashedCallback: () => (probe.irvCrashed = true),
    })
  })

  for (const multiplier of MULTIPLIERS) {
    const measured = await mgbaRate(page, multiplier)
    report({ stream: FIRST, engine: 'mGBA', ...measured })
    expect(measured.multiplier).toBe(multiplier)
    expect(measured.fps).toBeGreaterThan(0)
  }
  expect(await page.evaluate(() => (globalThis as Probe).irvCrashed)).toBe(false)
})

/** The frame of the hand-made battle at fast from which the third test clicks 1x. */
const LEAVE_FAST_AT = 1000
/** How long the third test holds the page's main thread after the click, as a loaded machine. */
const HOLD_MS = 300

/** What the page callback of the third test uses; the e2e's tsconfig knows no DOM. */
interface PageSide {
  irvWasmViewer: { status(): { frame: number } | undefined }
  requestAnimationFrame(callback: () => void): number
  document: { querySelector(selector: string): { click(): void } | null }
}

// In an animation frame at LEAVE_FAST_AT or later it clicks 1x as a visitor does, reads the frame,
// holds the main thread HOLD_MS and reads the frame again, so no draw grants a frame in between.
// The page's draw asked for its animation frame first, so the callback runs right after a draw.
async function leaveFastHeld(page: Page): Promise<{ from: number; to: number }> {
  return page.evaluate(
    ([at, ms]) =>
      new Promise<{ from: number; to: number }>((done) => {
        const side = globalThis as unknown as PageSide
        const frameNow = () => side.irvWasmViewer.status()?.frame ?? 0
        const tick = () => {
          if (frameNow() < at) {
            side.requestAnimationFrame(tick)
            return
          }
          side.document.querySelector('#speed input[value="1x"]')?.click()
          const from = frameNow()
          const until = performance.now() + ms
          while (performance.now() < until) {
            // The main thread stays busy, as on a loaded machine.
          }
          done({ from, to: frameNow() })
        }
        side.requestAnimationFrame(tick)
      }),
    [LEAVE_FAST_AT, HOLD_MS] as const,
  )
}

test('the viewer holds hand-made at the frame where it leaves fast for 1x, with the main thread held, and plays it to END at 1x', async ({
  page,
}) => {
  const missing = missingForModule()
  test.skip(
    missing.length > 0,
    `missing ${missing.join(', ')}; run ${WASM_BUILD_STEPS}, or set IRV_BASE_ROM`,
  )
  test.setTimeout(400_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const handMade = await handMadeBytes()

  await page.goto('/')
  await page.getByLabel('Your US Emerald (stays in this tab)').setInputFiles(DUMP)
  await page.getByLabel('Fast').check()
  await playStream(page, HAND_MADE, handMade)
  expect((await status(page))?.speed).toBe('fast')

  await test.step('leaving fast for 1x holds the game at the frame of the switch', async () => {
    const { from, to } = await leaveFastHeld(page)
    report({ stream: HAND_MADE, speed: 'fast to 1x, held', from, to, step: to - from })
    expect(from).toBeGreaterThanOrEqual(LEAVE_FAST_AT)
    // Before #104 the worker ran on at fast through the hold: 143 frames (docs/sound-skip.md).
    expect(to - from).toBeLessThanOrEqual(2)
    expect((await status(page))?.speed).toBe('1x')
  })

  await test.step('the hand-made battle reaches END at 1x', async () => {
    const end = await finished(page, 240_000)
    expect(end.done).toBe(end.total)
    expect((await status(page))?.speed).toBe('1x')
    await expect(page.getByLabel('1x')).toBeChecked()
  })

  expect(errors).toEqual([])
})
