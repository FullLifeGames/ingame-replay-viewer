// The live cases of wasm:run (#130): each starts one stream's process under timeout with the fake
// module (wasm-run-fake.ts) and reads its end through the parent's watch.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { describe, expect, it } from 'vitest'

import type { ShotPlan } from './rom-shot.ts'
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
