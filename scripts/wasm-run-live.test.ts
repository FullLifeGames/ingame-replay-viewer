// The live cases of wasm:run (#130): each starts one stream's process under timeout with the fake
// module (wasm-run-fake.ts) and reads its end through the parent's watch.
import { spawnSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { describe, expect, it } from 'vitest'

import type { ShotPlan } from './rom-shot.ts'
import { ceilingMessage } from './wasm-run-progress.ts'
import { finishStreams, playStreams } from './wasm-run-report.ts'
import { runStream } from './wasm-run.ts'

// A module of one function, trap, whose body is WebAssembly's unreachable.
const TRAP_WASM = [
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x04, 0x01, 0x60, 0x00, 0x00, 0x03, 0x02,
  0x01, 0x00, 0x07, 0x08, 0x01, 0x04, 0x74, 0x72, 0x61, 0x70, 0x00, 0x00, 0x0a, 0x05, 0x01, 0x03,
  0x00, 0x00, 0x0b,
]

/** A factory module for --play: the fake, with `onFrame` run at the start of each frame. */
function writeFakeModule(dir: string, onFrame: string): string {
  const path = join(dir, 'fake-module.mjs')
  const fake = pathToFileURL(join(import.meta.dirname, 'wasm-run-fake.ts')).href
  writeFileSync(
    path,
    `import { fakeModule, playing } from '${fake}'
const bytes = Uint8Array.from(${JSON.stringify(TRAP_WASM)})
const { trap } = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
const script = (frame) => {
  ${onFrame}
  return { progress: playing(1), colour: 0 }
}
export default (hooks) => fakeModule(script).factory(hooks)
`,
  )
  return path
}

const onePlan = (name: string): ShotPlan => ({
  name,
  stream: undefined,
  scenes: [],
  missing: [],
  expect: 'finished',
  ops: [],
})

// The live trap starts timeout and a plain Node process that loads the runner: 1 to 3 s alone,
// so the limit leaves room for a loaded machine (#92).
const LIVE_TRAP_LIMIT = 20_000

describe('a trap of the module in its own process', { timeout: LIVE_TRAP_LIMIT }, () => {
  it('reaches the report through timeout and node --play, with the trap and its frame', async () => {
    const runDir = mkdtempSync(join(tmpdir(), 'irv-trap-'))
    try {
      const module = writeFakeModule(runDir, 'if (frame === 5) trap()')
      const run = { runDir, module, errors: [], baseline: { mode: 'plain' as const, out: runDir } }
      const reports = await playStreams([onePlan('trap')], (one) => runStream(one, run))
      expect(reports[0]?.failure).toEqual({ message: 'RuntimeError: unreachable', frame: 4 })
      const lines: string[] = []
      finishStreams(reports, runDir, (line) => lines.push(line))
      expect(lines[0]).toMatch(
        /^trap: FAILED, the module trapped after 4 frames: RuntimeError: unreachable, [\d.]+ s$/,
      )
    } finally {
      rmSync(runDir, { recursive: true, force: true })
    }
  })
})

describe('the outcome of a trap (#201)', { timeout: LIVE_TRAP_LIMIT }, () => {
  it('keeps the trap’s stack beside its words and its frame', async () => {
    const runDir = mkdtempSync(join(tmpdir(), 'irv-stack-'))
    try {
      const module = writeFakeModule(runDir, 'if (frame === 5) trap()')
      const run = { runDir, module, errors: [], baseline: { mode: 'plain' as const, out: runDir } }
      await playStreams([onePlan('trap')], (one) => runStream(one, run))
      const outcome = JSON.parse(readFileSync(join(runDir, 'trap', 'outcome.json'), 'utf8')) as {
        trap: string
        frame: number
        stack: string
      }
      expect(outcome.trap).toBe('RuntimeError: unreachable')
      expect(outcome.frame).toBe(4)
      expect(outcome.stack).toContain('wasm-function')
    } finally {
      rmSync(runDir, { recursive: true, force: true })
    }
  })
})

// A short limit of silence in place of the 180 s. The fake hangs after its first frame line, so
// the case proves that the child's lines reach the watch. The child reached frame 3000 in about
// 1.7 s at a load of 10.5 on 6 cores; the limit leaves room for more load, and the case takes
// about HANG_SECONDS + 2 s.
const HANG_SECONDS = 8
const LIVE_HANG_LIMIT = 30_000

describe(
  'a module that never returns from a frame, in its own process',
  { timeout: LIVE_HANG_LIMIT },
  () => {
    it('ends the process when no frame line came for the limit, and names the hang', async () => {
      const runDir = mkdtempSync(join(tmpdir(), 'irv-hang-'))
      try {
        const module = writeFakeModule(runDir, 'if (frame === 3001) for (;;) {}')
        const baseline = { mode: 'plain' as const, out: runDir }
        const run = { runDir, module, errors: [], baseline, silenceSeconds: HANG_SECONDS }
        const reports = await playStreams([onePlan('hang')], (one) => runStream(one, run))
        expect(reports[0]?.failure).toEqual({
          message: `hang: no frame for ${String(HANG_SECONDS)} s after frame 3000, a hang inside the module`,
        })
      } finally {
        rmSync(runDir, { recursive: true, force: true })
      }
    })
  },
)

/** A run of `onePlan(name)` in a fresh folder, its stream hanging on frame 1; `more` joins it. */
async function playHanging(name: string, more: object, during?: () => void) {
  const runDir = mkdtempSync(join(tmpdir(), `irv-${name}-`))
  try {
    const module = writeFakeModule(runDir, 'if (frame === 1) for (;;) {}')
    const baseline = { mode: 'plain' as const, out: runDir }
    const run = { runDir, module, errors: [], baseline, silenceSeconds: HANG_SECONDS, ...more }
    const playing = playStreams([onePlan(name)], (one) => runStream(one, run))
    during?.()
    const reports = await playing
    // pgrep exits 1 when no process holds the run's folder in its command line.
    return { failure: reports[0]?.failure, left: spawnSync('pgrep', ['-f', runDir]).status }
  } finally {
    rmSync(runDir, { recursive: true, force: true })
  }
}

// A ceiling of a few seconds in place of the 2 h, under the watch's limit: timeout ends the child
// and exits 124, so the line names the ceiling and not a hang.
const SHORT_CEILING = 3

describe('the ceiling of one stream, in its own process', { timeout: LIVE_HANG_LIMIT }, () => {
  it('ends a stream at the ceiling it gets and names the ceiling', async () => {
    const { failure, left } = await playHanging('ceiling', { ceilingSeconds: SHORT_CEILING })
    expect(failure).toEqual({ message: ceilingMessage('ceiling', SHORT_CEILING) })
    expect(left).toBe(1)
  })
})

/** A parent of the run's own, which the case ends; it records each signal it gets again. */
function fakeParent() {
  const events = new EventEmitter()
  const resent: string[] = []
  const parent = {
    on: (end: string, listener: () => void) => events.on(end, listener),
    off: (end: string, listener: () => void) => events.off(end, listener),
    resend: (signal: string) => resent.push(signal),
  }
  return { events, resent, parent }
}

// The parent ends 2 s into the run, long before the watch's limit: a killed wasm:run leaves no
// stream running (U3 of the batch's review).
const PARENT_END_MS = 2000

describe('a run whose parent ends, in its own process', { timeout: LIVE_HANG_LIMIT }, () => {
  it.each(['exit', 'SIGINT', 'SIGTERM'])('ends the stream with the parent on %s', async (end) => {
    const { events, resent, parent } = fakeParent()
    const endParent = () => setTimeout(() => events.emit(end), PARENT_END_MS)
    const { failure, left } = await playHanging('parent', { parent }, endParent)
    expect(failure).toEqual({ message: `parent: ended with its parent on ${end}` })
    expect(left).toBe(1)
    expect(resent).toEqual(end === 'exit' ? [] : [end])
    expect(events.listenerCount(end)).toBe(0)
  })
})
