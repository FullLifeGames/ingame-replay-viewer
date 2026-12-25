import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Silence, Sound } from '../wasm/audio-opener'
import {
  CLICK_FOR_SOUND,
  HELD_MS,
  HTTP_LINE,
  READ_MS,
  roomAudio,
  withoutSound,
} from './emerald-room-sound'

/** An audio context whose browser holds it until `lets`. */
function heldContext() {
  const waiting: (() => void)[] = []
  const now = { state: 'suspended', free: false }
  const calls: string[] = []
  const settle = () => {
    now.state = 'running'
    for (const resolve of waiting.splice(0)) resolve()
  }
  const context = {
    get state() {
      return now.state
    },
    resume: () => {
      calls.push('resume')
      return new Promise<void>((resolve) => {
        waiting.push(resolve)
        if (now.free) settle()
      })
    },
    suspend: () => {
      calls.push('suspend')
      now.state = 'suspended'
      return Promise.resolve()
    },
  }
  const lets = () => {
    now.free = true
    settle()
  }
  return { context: context as unknown as AudioContext, now, calls, lets }
}

function audio(sound: Sound | Promise<Sound>, { secure = true } = {}) {
  const game = { started: false, silence: undefined as Silence | undefined }
  const openNow = vi.fn(() => Promise.resolve(sound))
  const made = roomAudio({ openNow }, secure, () => (game.started ? game : undefined))
  const ready = vi.fn()
  /** The game's start asks for the sound. */
  const start = () => {
    void made.ready().then(ready)
  }
  return { ...made, start, ready, game, openNow }
}

const passes = (ms = 0) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('the sound of Emerald in the battle room (#248)', () => {
  it('is there at once where the browser lets it play', async () => {
    const { context, lets } = heldContext()
    lets()
    const { start, ready, note, game } = audio(context)
    await passes()
    start()
    await passes()
    expect(ready).toHaveBeenCalledExactlyOnceWith(context)
    game.started = true
    expect([note(), note(), note()]).toEqual([undefined, undefined, undefined])
  })

  // Scene: the browser holds the sound until a click, or the machine has no audio device.
  it('holds the game for three seconds at most', async () => {
    const { context } = heldContext()
    const { start, ready } = audio(context)
    start()
    await passes(HELD_MS - 1)
    expect(ready).not.toHaveBeenCalled()
    await passes(1)
    expect(ready).toHaveBeenCalledExactlyOnceWith(context)
  })

  it('counts the three seconds of a held sound from its own coming', async () => {
    const { context } = heldContext()
    const { start, ready } = audio(context)
    await passes(1000)
    start()
    await passes(HELD_MS - 1001)
    expect(ready).not.toHaveBeenCalled()
    await passes(1)
    expect(ready).toHaveBeenCalledExactlyOnceWith(context)
  })

  it('holds no start for a sound that has been held for longer', async () => {
    const { context } = heldContext()
    const { start, ready } = audio(context)
    await passes(10 * HELD_MS)
    start()
    await passes()
    expect(ready).toHaveBeenCalledExactlyOnceWith(context)
  })

  // Scene: the first page of a cold run, whose audio takes long to open; the player still picks
  // the file.
  it('keeps a sound that opened before the start, however late', async () => {
    const { context, lets } = heldContext()
    lets()
    let come: (sound: Sound) => void = () => undefined
    const { start, ready, silent } = audio(new Promise<Sound>((resolve) => (come = resolve)))
    await passes(10 * HELD_MS)
    // The bar's button does not go off for a sound on its way.
    expect(silent()).toBeUndefined()
    come(context)
    await passes(HELD_MS)
    start()
    await passes()
    expect(ready).toHaveBeenCalledExactlyOnceWith(context)
    expect(silent()).toBeUndefined()
  })

  it('takes a sound that comes while the start waits', async () => {
    const { context, lets } = heldContext()
    lets()
    let come: (sound: Sound) => void = () => undefined
    const { start, ready } = audio(new Promise<Sound>((resolve) => (come = resolve)))
    await passes(10 * HELD_MS)
    start()
    await passes(HELD_MS - 1)
    come(context)
    await passes()
    expect(ready).toHaveBeenCalledExactlyOnceWith(context)
  })

  it('goes without sound when none comes in that time, and closes a late one', async () => {
    let come: (sound: Sound) => void = () => undefined
    const { start, ready, silent } = audio(new Promise<Sound>((resolve) => (come = resolve)))
    await passes(10 * HELD_MS)
    start()
    await passes(HELD_MS - 1)
    expect(ready).not.toHaveBeenCalled()
    await passes(1)
    expect(ready).toHaveBeenCalledOnce()
    expect(silent()).toBe(withoutSound('the page could not open its audio in time'))
    const late = { close: vi.fn(() => Promise.resolve()) }
    come(late as unknown as AudioContext)
    await passes()
    expect(late.close).toHaveBeenCalledOnce()
    expect(ready).toHaveBeenCalledOnce()
  })

  it('says why a sound failed to open, and holds no start for it', async () => {
    const refused = { reason: 'the audio did not open', words: '' }
    const { start, ready, silent } = audio(refused)
    await passes()
    expect(silent()).toBe(withoutSound(refused.reason))
    start()
    await passes()
    expect(ready).toHaveBeenCalledExactlyOnceWith(refused)
  })

  it('asks for a click once the game runs, and never again after it', async () => {
    const { context } = heldContext()
    const { note, wake, game } = audio(context)
    await passes(HELD_MS)
    expect([note(), note()]).toEqual([undefined, undefined])
    game.started = true
    // The first look may fall between the press and the browser's answer.
    expect([note(), note()]).toEqual([undefined, { kind: 'sound', text: CLICK_FOR_SOUND }])
    wake()
    // A machine without an audio device stays held.
    expect([note(), note(), note()]).toEqual([undefined, undefined, undefined])
  })

  it('takes the click for the sound', async () => {
    const { context, now, calls } = heldContext()
    const { wake, game, note } = audio(context)
    await passes(HELD_MS)
    game.started = true
    note()
    note()
    now.free = true
    calls.length = 0
    wake()
    expect(calls).toEqual(['resume'])
    expect(now.state).toBe('running')
  })

  // Scene: the player turned the sound off, or went back to Showdown's view.
  it('asks for nothing while the page itself holds the sound', async () => {
    const { context, lets, now } = heldContext()
    lets()
    const { hush, restore, note, game, wake, silent } = audio(context)
    await passes()
    game.started = true
    hush()
    expect(now.state).toBe('suspended')
    expect([note(), note(), note()]).toEqual([undefined, undefined, undefined])
    wake()
    expect(now.state).toBe('suspended')
    restore()
    expect(now.state).toBe('running')
    expect(silent()).toBeUndefined()
  })

  it('stays silent when the context comes after the page went out of sight', async () => {
    const { context, lets, now } = heldContext()
    lets()
    const { hush, start, ready } = audio(context)
    hush()
    await passes()
    start()
    await passes()
    expect(now.state).toBe('suspended')
    expect(ready).toHaveBeenCalledOnce()
  })
})

describe('Emerald without sound', () => {
  it('says over plain http why, once, and opens no audio', async () => {
    const { start, ready, silent, note, game, openNow } = audio(heldContext().context, {
      secure: false,
    })
    start()
    await passes()
    expect(openNow).not.toHaveBeenCalled()
    expect(ready).toHaveBeenCalledOnce()
    expect(silent()).toBe(HTTP_LINE)
    expect(note()).toBeUndefined()
    game.started = true
    expect(note()).toEqual({ kind: 'sound', text: HTTP_LINE })
    await passes(READ_MS - 1)
    expect(note()).toEqual({ kind: 'sound', text: HTTP_LINE })
    await passes(1)
    expect(note()).toBeUndefined()
    expect(note()).toBeUndefined()
  })

  it('lets a press end the sentence sooner', async () => {
    const { note, wake, game } = audio(heldContext().context, { secure: false })
    await passes()
    game.started = true
    expect(note()?.text).toBe(HTTP_LINE)
    wake()
    expect(note()).toBeUndefined()
  })

  it('names the reason that a run found', async () => {
    const { context, lets } = heldContext()
    lets()
    const { silent, note, game } = audio(context)
    await passes()
    game.started = true
    game.silence = { reason: 'the audio worklet failed', words: 'x' }
    expect(silent()).toBe('Emerald plays without sound: the audio worklet failed.')
    expect(note()?.text).toBe('Emerald plays without sound: the audio worklet failed.')
  })
})
