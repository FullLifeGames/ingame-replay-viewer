// A run on the page's own thread as run.ts starts it (#248): the game's samples have to reach the
// processor of the sound, through the ring that the run's status reads. The thread itself has its
// spec (own-thread.test.ts), and the ring over the port its own (port-sound.test.ts).
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { SoundSink } from './audio'
import { startOnPage } from './own-thread'
import { type Built, startRun } from './run'

vi.mock('./module-way', () => ({ wayHere: () => 'page', memoryOf: () => 'plain' }))
vi.mock('./layouts', () => ({ gameLayouts: () => ({}) }))
vi.mock('./game-run', () => ({ loadGlue: vi.fn() }))
vi.mock('./own-thread', () => ({
  startOnPage: vi.fn(() => ({ watch: () => undefined, stop: () => undefined })),
}))

const posted = vi.fn()
class Processor {
  readonly port = { onmessage: null, postMessage: posted }
  readonly context: unknown
  constructor(context: unknown) {
    this.context = context
  }
  connect() {
    return undefined
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('a run on the page’s own thread', () => {
  it('sends the game’s samples to the processor, through the ring that the run reads', () => {
    vi.stubGlobal('document', { baseURI: 'https://play.example/live/emerald/' })
    vi.stubGlobal('AudioWorkletNode', Processor)
    const context = { state: 'running', destination: {} } as unknown as AudioContext
    const built = { module: {}, slot: {} } as Built
    const run = startRun(built, { id: 'spec', stream: new Uint8Array(1) }, '1x', context)

    const sink = vi.mocked(startOnPage).mock.calls[0]?.[3] as SoundSink
    sink.push(new Float32Array([0.5, -0.5]))
    expect(posted).toHaveBeenCalledOnce()
    expect(sink).toBe(run.ring)
    expect(run.ring.totalWritten).toBe(2)
    expect(run.silence).toBeUndefined()
  })
})
