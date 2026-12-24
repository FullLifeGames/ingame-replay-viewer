import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GamePage } from './gen5-live-page'
import { heardIn, noDevice, readSamples, settledSound } from './gen5-room-sound'

/** A page whose code runs here, over the globals a spec stubs. */
const page = {
  evaluate: (fn: (arg: unknown) => unknown, arg: unknown) => Promise.resolve(fn(arg)),
} as unknown as GamePage

/** The game's output with `value` in every second sample. */
function stubSound(state: string, value: number) {
  const analyser = {
    fftSize: 0,
    getFloatTimeDomainData: (into: Float32Array) => {
      into.forEach((_, at) => (into[at] = at % 2 === 0 ? value : 0))
    },
  }
  const taps: string[] = []
  const gain = { connect: () => taps.push('on'), disconnect: () => taps.push('off') }
  const audioCtx = { state, createAnalyser: () => analyser }
  const AL = { currentCtx: { gain, audioCtx } }
  vi.stubGlobal('EJS_emulator', { gameManager: { Module: { AL } } })
  return taps
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("the game's sound in the frame (#247)", () => {
  it('hears samples beside the output, and takes its analyser away again', async () => {
    vi.useFakeTimers()
    const taps = stubSound('running', -0.25)
    const read = readSamples(page)
    await vi.runAllTimersAsync()
    expect(heardIn(await read)).toEqual({
      ok: true,
      line: '50 % of the samples are not zero, the loudest is 0.250',
    })
    expect(taps).toEqual(['on', 'off'])
  })

  it('misses a silent game, and one with no output', async () => {
    vi.useFakeTimers()
    stubSound('running', 0)
    const read = readSamples(page)
    await vi.runAllTimersAsync()
    expect(heardIn(await read).ok).toBe(false)
    vi.stubGlobal('EJS_emulator', undefined)
    expect(heardIn(await readSamples(page)).ok).toBe(false)
  })

  it('gives the state once the context runs, or as it stands', async () => {
    stubSound('running', 1)
    expect((await settledSound(page)).state).toBe('running')
    stubSound('suspended', 1)
    expect((await settledSound(page, 0)).state).toBe('suspended')
  })

  // Scene: Firefox on the build machine says the page may play sound, and has nothing to play it on.
  it('tells a machine without a sound device from a page that waits for a click', () => {
    expect(noDevice({ state: 'suspended', policy: 'allowed' }, false)).toBe(true)
    expect(noDevice({ state: 'suspended', policy: 'disallowed' }, false)).toBe(false)
    expect(noDevice({ state: 'suspended', policy: undefined }, false)).toBe(false)
    expect(noDevice({ state: 'suspended', policy: undefined }, true)).toBe(true)
    expect(noDevice({ state: 'none', policy: 'allowed' }, true)).toBe(false)
    expect(noDevice({ state: 'running', policy: 'allowed' }, true)).toBe(false)
  })
})
