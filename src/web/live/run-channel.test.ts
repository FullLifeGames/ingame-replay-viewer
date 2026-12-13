import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { SlotDescription } from '../../patch/slot'
import { createShared, writeStatus } from '../wasm/protocol'
import { partsWritten } from '../wasm/live-channel'
import { type Built, type Picked, type Run, startRun, stopRun, watchRun } from '../wasm/run'
import { runChannel } from './run-channel'

// The run is a fake: run.ts starts a worker, which no spec has.
vi.mock('../wasm/run', () => ({ startRun: vi.fn(), stopRun: vi.fn(), watchRun: vi.fn() }))

const control = () => createShared(2).control
const RUN = { failure: undefined, control: new Int32Array(control()) } as Run
const STREAM = new Uint8Array(10)
const BUILT = { slot: { capacity: 30 } as SlotDescription } as Built
const SOUND = { reason: 'silent for the spec', words: '' }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(startRun).mockReturnValue(RUN)
})

const opened = () => {
  const failed = vi.fn()
  return { ...runChannel({ built: BUILT, sound: () => SOUND, failed }), failed }
}

/** What the run was started with. */
function picked(): Picked & { live: SharedArrayBuffer } {
  const given = vi.mocked(startRun).mock.calls[0]?.[1]
  if (given?.live === undefined) throw new Error('the run got no live buffer')
  return { ...given, live: given.live }
}

describe('the channel of an Emerald run', () => {
  it('hands the run a live buffer that takes a part as soon as start returns', () => {
    const { channel, run } = opened()
    channel.start(STREAM)
    channel.append(new Uint8Array([1, 2]))
    expect(run()).toBe(RUN)
    expect(picked().stream).toBe(STREAM)
    expect([...partsWritten(picked().live)]).toEqual([1, 2])
  })

  it('leaves the room that the slot has after the stream', () => {
    const { channel } = opened()
    channel.start(STREAM)
    channel.append(new Uint8Array(20))
    expect(() => {
      channel.append(new Uint8Array(1))
    }).toThrow('room for 0 more')
  })

  it('does nothing before the run and shows an idle menu', () => {
    const { channel, run, stop } = opened()
    channel.append(new Uint8Array([1]))
    channel.close(1)
    stop()
    expect(run()).toBeUndefined()
    expect(channel.mirror()).toMatchObject({ menu: 0, state: 'idle' })
    channel.start(STREAM)
    expect([...partsWritten(picked().live)]).toEqual([])
    expect(stopRun).not.toHaveBeenCalled()
  })

  it('says that the game finished once the run reports it', () => {
    const { channel } = opened()
    expect(channel.finished()).toBe(false)
    channel.start(STREAM)
    expect(channel.finished()).toBe(false)
    const done = { done: 1, total: 1, turn: 1, error: 0, finished: true, playing: false }
    writeStatus(RUN.control, 5, done)
    expect(channel.finished()).toBe(true)
  })

  it('passes on the run’s failure and stops the run', () => {
    const { channel, stop, failed } = opened()
    channel.start(STREAM)
    expect(watchRun).toHaveBeenCalledWith(RUN, failed)
    stop()
    expect(stopRun).toHaveBeenCalledWith(RUN)
  })
})
