// The WebAssembly page's test hook for the e2e: the module's build outputs and the dump the page
// needs, the run's status through `irvWasmViewer`, its pace and sound over a stretch of wall time
// against the tick rule with the game worker's account from the kernel and the machine's load
// (scripts/web-pace.ts, scripts/web-sched.ts), and the report line. Only numbers leave this
// module; the frames and the sound stay in the page.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page } from '@playwright/test'

import { loadBuildConfig } from '../scripts/rom-config.ts'
import { OUTPUT_NAMES } from '../scripts/rom-outputs.ts'
import { buildPaths, REPO_DIR } from '../scripts/rom-paths.ts'
import { readPreflightInput } from '../scripts/rom-preflight.ts'
import { PROGRESS_HEADER_PATH, readProgressLayout } from '../scripts/rom-shot-run.ts'
import { planStreams } from '../scripts/rom-shot.ts'
import { wasmPaths } from '../scripts/wasm-compile.ts'
import { LINK_OUTPUTS } from '../scripts/wasm-link.ts'
import { WASM_OUTPUT_NAMES } from '../scripts/wasm-outputs.ts'
import {
  judgePace,
  judgeSound,
  readLoad,
  type PaceVerdict,
  type SoundVerdict,
  windowLoad,
} from '../scripts/web-pace.ts'
import { startAccount } from '../scripts/web-sched.ts'
import { WASM_FILES } from '../src/web/wasm/files.ts'
import { GBA_FRAMES_PER_SECOND, MIXER_RATE } from '../src/web/wasm/protocol.ts'
import { takeAsks } from './asks.ts'

/** The user's US Emerald, found by the build's rule. */
export const DUMP = readPreflightInput(process.env, loadBuildConfig().baseRom.sha1).baseRomPath
export const SLOT = join(buildPaths().outDir, OUTPUT_NAMES.slot)
const NEEDED = [
  join(wasmPaths(REPO_DIR).out, LINK_OUTPUTS.js),
  join(wasmPaths(REPO_DIR).out, WASM_OUTPUT_NAMES.patch),
  SLOT,
]

/** What the WebAssembly page needs to run a replay and is not there: the dump or a build output. */
export const missingForModule = (): string[] =>
  [DUMP, ...NEEDED].filter((path) => !existsSync(path))

/**
 * Holds the page's build of the module open until the returned release: the build fetches the
 * patch (src/web/wasm/run.ts), and the route lets that fetch through once released. A later
 * build's fetch passes at once.
 */
export async function holdBuild(page: Page): Promise<() => void> {
  let release: () => void = () => undefined
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(`**/${WASM_FILES.patch}`, async (route) => {
    await released
    await route.continue()
  })
  return release
}

// An AudioContext whose resume() rejects, as a browser that blocks the page's sound has; its
// words read "refused for the test". The e2e's tsconfig knows no DOM, so the script is text.
export const REFUSING_AUDIO =
  'globalThis.AudioContext = class extends AudioContext {' +
  "resume() { return Promise.reject(new Error('refused for the test')) } }"

/** The hand-made battle's id, as the shot tool plans it. */
export const HAND_MADE = 'hand-made'

/** The hand-made battle's instruction stream, which the test hook plays without a pick. */
export async function handMadeBytes(): Promise<number[]> {
  const layout = readProgressLayout(readFileSync(PROGRESS_HEADER_PATH, 'utf8'))
  const [plan] = await planStreams([HAND_MADE], layout)
  return [...(plan?.stream ?? [])]
}

/** The run's sound: samples through the ring, left and right counted apart. */
interface Sound {
  written: number
  /** Read includes the samples the worklet skipped to hold its latency cap. */
  read: number
  writtenToEnd: number | undefined
  overruns: number
  skipped: number
  underruns: number
  /** The samples that wait in the ring before the worklet plays, left and right counted. */
  reserve: number
  rms: number
  rate: number | undefined
  state: string | undefined
  /** Why the run plays without sound: our reason and the browser's words (#90). */
  silence: { reason: string; words: string } | undefined
}

interface Status {
  audio: Sound
  frame: number
  finishedAt: number
  done: number
  total: number
  /** The turn the game reached, 0 before turn 1. */
  turn: number
  finished: boolean
  /** Whether the viewer's Pause holds the run (#57). */
  paused: boolean
  speed: string
  wallMs: number
  finishedMs: number | undefined
  failure: string | undefined
  runs: { started: number; live: number }
  /** Above 0 while a jump goes to its turn (#217). */
  opening: number
  /** The milliseconds from the press to a jump's first frame shown. */
  openedMs: number | undefined
}

interface Hook {
  play(id: string, bytes: number[]): Promise<string>
  status(): Status | undefined
}

export const status = (page: Page): Promise<Status | undefined> =>
  page.evaluate(() => (globalThis as unknown as { irvWasmViewer: Hook }).irvWasmViewer.status())

/** Starts the stream `bytes` under the replay id `id` through the hook, with no click. */
export async function playStream(page: Page, id: string, bytes: number[]): Promise<void> {
  await page.evaluate(
    async ([name, stream]) =>
      (globalThis as unknown as { irvWasmViewer: Hook }).irvWasmViewer.play(name, stream),
    [id, bytes] as const,
  )
}

/**
 * Waits until the run's status passes `reached`, read every `interval` ms; the game's failure line
 * ends the wait at once.
 */
export async function waitFor(
  page: Page,
  reached: (now: Status) => boolean,
  timeout: number,
  interval = 1_000,
): Promise<Status> {
  await expect
    .poll(
      async () => {
        const now = await status(page)
        if (now === undefined) return undefined
        return now.failure ?? (reached(now) || undefined)
      },
      { timeout, intervals: [interval] },
    )
    .toBeDefined()
  const now = (await status(page)) as Status
  expect(now.failure).toBeUndefined()
  return now
}

// Waits for END, and stops at once when the game failed: its line, not a timeout, fails the test.
export const finished = (page: Page, timeout: number): Promise<Status> =>
  waitFor(page, (now) => (now.finishedMs ?? 0) > 0, timeout)

/**
 * Over `ms` of a running game: frames per second, and left and right pairs per second that went
 * into the audio ring and out to the worklet, each against the mixer's rate. A page under load reads
 * both ends at free moments, so the pace gate goes by the page's asks and not by these frames.
 */
async function rate(page: Page, ms: number) {
  const before = (await status(page)) as Status
  await page.waitForTimeout(ms)
  const after = (await status(page)) as Status
  const perSecond = (from: number, to: number) =>
    ((to - from) * 1000) / (after.wallMs - before.wallMs)
  const pairs = (from: number, to: number) => perSecond(from, to) / 2 / MIXER_RATE
  const [from, to] = [before.audio, after.audio]
  return {
    paced: perSecond(before.frame, after.frame),
    written: pairs(from.written, to.written),
    read: pairs(from.read, to.read),
    played: pairs(from.read - from.skipped, to.read - to.skipped),
    rms: to.rms,
    sound: to,
  }
}

/** The milliseconds that `samples` of the ring, left and right counted, play at the mixer's rate. */
export const ringMs = (samples: number): number => (samples / 2 / MIXER_RATE) * 1000

export const report = (numbers: Record<string, number | string>): void => {
  process.stdout.write(`wasm-play: ${JSON.stringify(numbers)}\n`)
}

type Measured = Awaited<ReturnType<typeof rate>>

/**
 * The pace of the page and its game, judged by the page's asks in the window with the game worker's
 * account and the load per core (scripts/web-pace.ts), and the sound written into the ring at the
 * mixer's rate: at 2x the worker filters twice the frames and keeps one pair of each two, so the
 * ring fills as fast as at 1x.
 */
function expectPace({ rms }: Measured, pace: PaceVerdict, sound: SoundVerdict): void {
  expect(pace.passes, pace.line).toBe(true)
  expect(sound.passes, sound.line).toBe(true)
  expect(rms).toBeGreaterThan(0)
}

/**
 * 2 s after a start or a switch, the next 5 s of `stream` against `factor`, reported as `speed`
 * with the pace's verdict and the load the window saw. The page's asks come from watchAsks
 * (asks.ts), which the test calls before it opens the page.
 */
export async function measure(
  page: Page,
  stream: string,
  speed: string,
  factor: number,
): Promise<Measured> {
  await page.waitForTimeout(2_000)
  const loadBefore = readLoad()
  const endAccount = startAccount()
  await takeAsks(page)
  const measured = await rate(page, 5_000)
  const { asks, now } = await takeAsks(page)
  const account = endAccount()
  const loadPerCore = windowLoad([loadBefore, readLoad()])
  const { paced, written, read, played, rms } = measured
  const ratio = paced / GBA_FRAMES_PER_SECOND / factor
  const window = now - (asks[0]?.at ?? now)
  const pace = judgePace({ asks, window, factor, loadPerCore, account })
  const sound = judgeSound({ written, ratio })
  const lines = { pace: pace.line, sound: sound.line }
  report({ stream, speed, ratio, written, read, played, rms, ...lines, loadPerCore, ...account })
  expectPace(measured, pace, sound)
  return measured
}
