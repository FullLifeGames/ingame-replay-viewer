// The sound of a game on the page's own thread (#248): the page sends each frame's samples over the
// audio node's port, and the processor keeps the ring. The port here hands each message over at once
// and moves what the sender transfers, as a real port does.
import { describe, expect, it } from 'vitest'

import { AUDIO_STOP, audioHandler } from './audio'
import { MEASURED_SAMPLES, PortSound, ringProcessor } from './port-sound'
import { createShared, MIXER_RATE, writeOpening, writePace } from './protocol'
import { AudioRing } from './ring'

const RATE = 100
const stereo = (...frames: [number, number][]) => Float32Array.from(frames.flat())
/** `pairs` pairs of sound, numbered from `from` on, left and right alike. */
const numbered = (from: number, pairs: number) =>
  Float32Array.from({ length: 2 * pairs }, (_, i) => from + Math.floor(i / 2))

/** A page's PortSound and the processor at the other end of its port. */
function linked({ capacity = 64, latency = 32, reserve = 4 } = {}) {
  const context = { state: 'running' }
  const reports: unknown[] = []
  let posts = 0
  const port: {
    onmessage: ((event: MessageEvent<unknown>) => void) | null
    postMessage(message: unknown, transfer: ArrayBuffer[]): void
  } = {
    onmessage: null,
    postMessage: (message, transfer) => {
      posts++
      processor.receive(structuredClone(message, { transfer }))
    },
  }
  const options = { capacity, rate: RATE, latency, reserve }
  const processor = ringProcessor(options, RATE, (report) => {
    reports.push(report)
    port.onmessage?.({ data: report } as MessageEvent<unknown>)
  })
  const sound = new PortSound({ port, context })
  /** Plays `frames` output frames; returns the left output and whether the processor lives on. */
  const play = (frames: number) => {
    const out = [new Float32Array(frames), new Float32Array(frames)]
    const lives = processor.process([out])
    return { left: [...(out[0] ?? [])], lives }
  }
  return { sound, processor, context, reports, play, posts: () => posts }
}

describe('the ring in the worklet, fed over the port (#248)', () => {
  it('plays nothing until its reserve waits, then plays the frames in order', () => {
    const { sound, play } = linked({ reserve: 6, latency: 12 })
    sound.push(stereo([1, 1], [2, 2]))
    expect(play(2).left).toEqual([0, 0])
    sound.push(stereo([3, 3]))
    expect(play(3).left).toEqual([1, 2, 3])
  })

  it('holds what waits at the latency cap, skipping the oldest', () => {
    const { sound, play } = linked({ latency: 8 })
    sound.push(numbered(1, 6))
    expect(play(2).left).toEqual([5, 6])
    play(RATE)
    expect(sound.skipped).toBe(8)
  })

  it('counts a dry spell once and waits for the reserve again', () => {
    const { sound, play } = linked({ reserve: 4 })
    sound.push(numbered(1, 2))
    play(4)
    play(4)
    sound.push(numbered(3, 1))
    expect(play(2).left).toEqual([0, 0])
    play(RATE)
    expect(sound.underruns).toBe(1)
  })

  it('drops what its full ring cannot take and counts an overrun', () => {
    const { sound, play } = linked({ capacity: 8, latency: 8 })
    sound.push(numbered(1, 6))
    play(RATE)
    expect([sound.overruns, sound.totalWritten]).toEqual([1, 12])
  })
})

describe('the counts that come back over the port', () => {
  it('come once a second of output, not with each block', () => {
    const { sound, play, reports } = linked()
    sound.push(numbered(1, 8))
    for (let block = 0; block < 9; block++) play(10)
    expect(reports).toEqual([])
    expect(sound.totalRead).toBe(0)
    play(10)
    expect(reports).toEqual([{ skipped: 0, underruns: 1, overruns: 0, read: 16, waiting: 0 }])
    expect([sound.totalRead, sound.underruns, sound.waiting]).toEqual([16, 1, 0])
    for (let block = 0; block < 20; block++) play(10)
    expect(reports).toHaveLength(3)
  })

  it('come once more at the stop, and then the processor plays no more', () => {
    const { sound, processor, play, reports } = linked()
    sound.push(numbered(1, 8))
    play(3)
    processor.receive(AUDIO_STOP)
    expect(reports).toHaveLength(1)
    expect(sound.totalRead).toBeGreaterThan(0)
    sound.push(numbered(9, 8))
    expect(play(4)).toEqual({ left: [0, 0, 0, 0], lives: false })
    expect(reports).toHaveLength(1)
  })
})

describe('what the page keeps of the sound itself', () => {
  it('counts the samples written and keeps the newest for the meter', () => {
    const { sound } = linked({ capacity: 2 ** 14, latency: 2 ** 14 })
    const samples = numbered(1, MEASURED_SAMPLES)
    sound.push(samples.subarray(0, 6))
    sound.push(samples.subarray(6))
    expect(sound.totalWritten).toBe(samples.length)
    const newest = new Float32Array(MEASURED_SAMPLES + 2)
    expect(sound.recent(newest)).toBe(MEASURED_SAMPLES)
    expect([...newest.subarray(0, 3)]).toEqual([0, 0, samples[MEASURED_SAMPLES]])
    expect(newest.at(-1)).toBe(MEASURED_SAMPLES)
  })

  it('leaves the frame it was handed as it is, since it lies in the module’s memory', () => {
    const { sound, play } = linked()
    const memory = numbered(1, 8)
    sound.push(memory.subarray(0, 8))
    expect(memory).toHaveLength(16)
    expect(play(2).left).toEqual([1, 2])
  })

  it('sends nothing while the browser holds the context suspended', () => {
    const { sound, context, posts } = linked()
    context.state = 'suspended'
    sound.push(numbered(1, 4))
    expect([posts(), sound.totalWritten]).toEqual([0, 8])
    context.state = 'running'
    sound.push(numbered(5, 4))
    expect(posts()).toBe(1)
  })

  it('counts and measures for a run without an audio node', () => {
    const sound = new PortSound(undefined)
    sound.push(stereo([1, 1]))
    expect(sound.totalWritten).toBe(2)
  })
})

describe('the processor over a worker’s shared ring', () => {
  it('plays what the worker wrote, posts no counts, and ends on AUDIO_STOP', () => {
    const buffer = createShared(16).audio
    new AudioRing(buffer).push(numbered(1, 4))
    const reports: unknown[] = []
    const options = { ring: buffer, rate: RATE, latency: 8, reserve: 4 }
    const processor = ringProcessor(options, RATE, (report) => reports.push(report))
    const out = [new Float32Array(2), new Float32Array(2)]
    processor.receive(numbered(5, 2))
    expect(processor.process([out])).toBe(true)
    expect([...(out[0] ?? [])]).toEqual([1, 2])
    processor.receive(AUDIO_STOP)
    expect(processor.process([out])).toBe(false)
    expect(reports).toEqual([])
  })
})

describe('the worker’s hook over the port', () => {
  const memory = new Uint8Array(64)
  new Float32Array(memory.buffer, 16, 4).set([0.5, -0.5, 0.25, -0.25])

  function hooked() {
    const end = linked()
    const control = createShared(2, 'plain').control
    const hook = audioHandler(() => ({ HEAPU8: memory }), control, end.sound)
    return { ...end, hook, control: new Int32Array(control) }
  }

  it('sends no message at no limit, so none pile up', () => {
    const { hook, control, posts, sound } = hooked()
    writePace(control, 'fast')
    for (let frame = 0; frame < 100; frame++) hook(16, 4, MIXER_RATE)
    expect([posts(), sound.totalWritten]).toEqual([0, 0])
  })

  it('sends half the samples at 2x, and none while a jump opens', () => {
    const { hook, control, posts, sound } = hooked()
    writePace(control, '2x')
    writeOpening(control, 3)
    hook(16, 4, MIXER_RATE)
    expect(posts()).toBe(0)
    writeOpening(control, 0)
    hook(16, 4, MIXER_RATE)
    expect([posts(), sound.totalWritten]).toEqual([1, 2])
  })
})
