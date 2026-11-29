import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { describe, expect, it } from 'vitest'

import { checkShots, SCREEN } from './rom-shot-probes.ts'
import type { ProgressLayout } from './rom-shot-run.ts'
import type { Scene } from './rom-shot-scenes.ts'
import type { ShotPlan } from './rom-shot.ts'
import { frameLines } from './wasm-hashes.ts'
import {
  AUDIO_SAMPLES,
  fakeModule,
  KEYS_UP,
  LAYOUT,
  playing,
  SLOT_LAYOUT,
} from './wasm-run-fake.ts'
import { finishStreams, playStreams } from './wasm-run-report.ts'
import { playCommand, playModule, runPlace, runStream, STALL_FRAMES } from './wasm-run.ts'

// The class of a WebAssembly trap, by its name.
class RuntimeError extends Error {
  override name = 'RuntimeError'
}

const scene = (name: string, done: number, frames: number): Scene => ({
  name,
  shots: [{ name, done, frames }],
  check: { probe: 'text', shot: name, region: { x: 0, y: 0, width: 1, height: 1 } },
})

// Each case plays the fake module for hundreds to thousands of frames, about 1 s alone. The first
// took over 5.5 s in a full check while a second heavy run loaded the machine (#92); the limit is
// twice that or more.
const PLAY_LIMIT = 15_000

describe('playing a stream in the module', { timeout: PLAY_LIMIT }, () => {
  it('writes the stream into the slot with its length at +0x10 before AgbMain runs', async () => {
    const fake = fakeModule((frame) => ({ progress: playing(frame < 5 ? 0 : 34), colour: 0 }))
    const stream = Uint8Array.from([1, 0, 0x22, 7, 9])
    await playModule(fake.factory, { stream, scenes: [], layout: LAYOUT })
    const slot = fake.slotAtStart()
    expect(slot).toBeDefined()
    const view = new DataView((slot as Uint8Array).buffer)
    expect(view.getUint32(0x10, true)).toBe(stream.length)
    const at = SLOT_LAYOUT.headerSize
    expect(Array.from((slot as Uint8Array).subarray(at, at + 6))).toEqual([1, 0, 0x22, 7, 9, 0])
  })

  it('leaves the slot empty when it gets no stream', async () => {
    const fake = fakeModule(() => ({ progress: { ...playing(0, 0), error: 1 }, colour: 0 }))
    await playModule(fake.factory, { stream: undefined, scenes: [], layout: LAYOUT })
    expect(new DataView((fake.slotAtStart() as Uint8Array).buffer).getUint32(0x10, true)).toBe(0)
  })

  it(`ends a run as a stall after ${String(STALL_FRAMES)} frames on one op, with that op`, async () => {
    const fake = fakeModule((frame) => ({ progress: playing(frame < 100 ? 2 : 3), colour: 0 }))
    const run = await playModule(fake.factory, { stream: undefined, scenes: [], layout: LAYOUT })
    expect(run.output.status).toEqual({
      status: 'stall',
      frame: 100 + STALL_FRAMES,
      done: 3,
      total: 34,
      turn: 0,
      error: 0,
    })
    expect(run.frames.has('final')).toBe(true)
  })

  it('reads finished at the offsets of the layout it gets', async () => {
    const moved: ProgressLayout = {
      ...LAYOUT,
      offsets: { done: 2, total: 0, turn: 4, error: 9, finished: 6, playing: 7 },
    }
    const done = { ...playing(34), finished: true }
    const fake = fakeModule(
      (frame) => ({ progress: frame < 50 ? playing(5) : done, colour: 0 }),
      moved,
    )
    const run = await playModule(fake.factory, { stream: undefined, scenes: [], layout: moved })
    expect(run.output.status).toMatchObject({ status: 'finished', frame: 50, done: 34, total: 34 })
    expect(run.finishedAt).toBe(50)
  })

  it('takes a shot `frames` frames after its op is reached while the game plays', async () => {
    const fake = fakeModule((frame) => ({
      progress: frame < 10 ? { ...playing(1), playing: false } : playing(Math.min(frame, 40)),
      colour: frame,
    }))
    const scenes = [scene('one', 1, 0), scene('twenty', 20, 5)]
    const run = await playModule(fake.factory, { stream: undefined, scenes, layout: LAYOUT })
    expect(run.output.shots).toEqual([{ shot: 'twenty', frame: 25, done: 25 }])
    expect(run.frames.has('one')).toBe(false)
    expect(run.frames.get('twenty')?.rgb.subarray(0, 3)).toEqual(Uint8Array.from([0xce, 0, 0]))
  })

  it('logs the frame each op starts, from the first frame the game plays, as the shot tool (#71)', async () => {
    const end = { ...playing(3, 3), finished: true }
    const fake = fakeModule((frame) => ({
      progress:
        frame < 10
          ? { ...playing(0, 3), playing: false }
          : frame < 14
            ? playing(frame < 12 ? 0 : 2, 3)
            : end,
      colour: 0,
    }))
    const run = await playModule(fake.factory, { stream: undefined, scenes: [], layout: LAYOUT })
    expect(run.output.ops).toEqual([
      { op: 0, frame: 10 },
      { op: 1, frame: 12 },
      { op: 2, frame: 12 },
      { op: 3, frame: 14 },
    ])
  })

  it('keeps playing past END while a shot is due and ends 600 frames later as finished', async () => {
    const end = { ...playing(34), finished: true }
    const fake = fakeModule((frame) => ({ progress: frame < 30 ? playing(1) : end, colour: 0 }))
    const scenes = [scene('held', 34, 600)]
    const run = await playModule(fake.factory, { stream: undefined, scenes, layout: LAYOUT })
    expect(run.output.status).toMatchObject({ status: 'finished', frame: 630, error: 0 })
    expect(run.output.shots).toEqual([{ shot: 'held', frame: 630, done: 34 }])
    expect(run.finishedAt).toBe(30)
  })

  it('ends a refused run 30 frames after the error, its last frame in the refusal colour', async () => {
    const red = 12 // REPLAY_REFUSED_RED, as the fake's own BGR555 colour
    const fake = fakeModule((frame) => ({
      progress: { ...playing(0, 0), playing: false, error: frame < 8 ? 0 : 1 },
      colour: frame < 8 ? 0x7fff : red,
    }))
    const run = await playModule(fake.factory, { stream: undefined, scenes: [], layout: LAYOUT })
    expect(run.output.status).toMatchObject({ status: 'error', frame: 38, error: 1 })
    // The fake draws one colour, so it shows no refusal text; its last frame is the backdrop.
    const backdrop = { probe: 'blank', shot: 'final', region: SCREEN.screen } as const
    expect(checkShots({ ...backdrop, colour: LAYOUT.refusedColour }, run.frames)).toEqual({
      pass: true,
      detail: 'one colour, 0x630000',
    })
  })

  it("counts the game's samples and measures their loudness", async () => {
    const end = { ...playing(34), finished: true }
    const fake = fakeModule((frame) => ({ progress: frame < 30 ? playing(1) : end, colour: 0 }))
    const run = await playModule(fake.factory, { stream: undefined, scenes: [], layout: LAYOUT })
    expect(run.audio.samples).toBe(run.output.status.frame * AUDIO_SAMPLES.length)
    expect(run.audio.rms).toBeCloseTo(0.5)
  })

  it('hashes every frame it plays, the last one too, for the A/B against the baseline', async () => {
    const end = { ...playing(34), finished: true }
    const fake = fakeModule((frame) => ({
      progress: frame < 30 ? playing(1) : end,
      colour: frame < 10 ? 0 : 7,
    }))
    const run = await playModule(fake.factory, { stream: undefined, scenes: [], layout: LAYOUT })
    expect(run.hashes.frames).toBe(30)
    expect(frameLines(run.hashes, 9)).toEqual(frameLines(run.hashes, 1))
    expect(frameLines(run.hashes, 10)).not.toEqual(frameLines(run.hashes, 9))
    expect(frameLines(run.hashes, 30)).toEqual(frameLines(run.hashes, 10))
  })

  it('holds B from frame N on, by writing KEYINPUT before each frame, for a run that asks (#68)', async () => {
    const end = { ...playing(34), finished: true }
    const script = (frame: number) => ({ progress: frame < 6 ? playing(1) : end, colour: 0 })
    const heldB = KEYS_UP & ~0x0002
    const fromThree = fakeModule(script)
    const request = { stream: undefined, scenes: [], layout: LAYOUT }
    await playModule(fromThree.factory, { ...request, holdBFrom: 3 })
    expect(fromThree.keys).toEqual([KEYS_UP, KEYS_UP, heldB, heldB, heldB, heldB])
    const fromFirst = fakeModule(script)
    await playModule(fromFirst.factory, { ...request, holdBFrom: 1 })
    expect(fromFirst.keys).toEqual(Array.from({ length: 6 }, () => heldB))
    const none = fakeModule(script)
    await playModule(none.factory, request)
    expect(none.keys).toEqual(Array.from({ length: 6 }, () => KEYS_UP))
  })

  it('fails when AgbMain returns, which the game never does', async () => {
    const fake = fakeModule(() => ({ progress: playing(1), colour: 0 }), LAYOUT, 3)
    await expect(
      playModule(fake.factory, { stream: undefined, scenes: [], layout: LAYOUT }),
    ).rejects.toThrow('AgbMain returned after 3 frames')
  })

  it('passes a trap on with the frame it happened on', async () => {
    const fake = fakeModule((frame) => {
      if (frame === 4) throw new RuntimeError('unreachable')
      return { progress: playing(1), colour: 0 }
    })
    await expect(
      playModule(fake.factory, { stream: undefined, scenes: [], layout: LAYOUT }),
    ).rejects.toThrow('the module trapped after 3 frames: RuntimeError: unreachable')
  })
})

describe('the run of one stream', () => {
  it('runs in its own process under timeout with the ceiling of 2 h behind the watch (#130)', () => {
    const [command, ...args] = playCommand('/repo/build/wasm/run/hand-made')
    expect(command).toBe('timeout')
    expect(args.slice(0, 2)).toEqual(['--kill-after=10', '7200'])
    expect(args.slice(3)).toEqual([
      expect.stringMatching(/scripts\/wasm-run\.ts$/),
      '--play',
      '/repo/build/wasm/run/hand-made',
    ])
  })
})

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

describe('the module a run plays', () => {
  it('is the module of build/wasm, its runs in build/wasm/run', () => {
    expect(runPlace('/repo/build/wasm')).toEqual({
      module: '/repo/build/wasm/irv-emerald.js',
      runDir: '/repo/build/wasm/run',
    })
  })

  it('is the sanitized module under build/wasm/sanitize with --sanitize (#44)', () => {
    expect(runPlace('/repo/build/wasm', 'shift')).toEqual({
      module: '/repo/build/wasm/sanitize/irv-emerald.js',
      runDir: '/repo/build/wasm/sanitize/run',
    })
  })
})
