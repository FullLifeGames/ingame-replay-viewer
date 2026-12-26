import { beforeEach, describe, expect, it, vi } from 'vitest'

import liveHeader from '../../../rom/gen3/include/replay_live.h?raw'
import readsHeader from '../../../rom/gen3/wasm/include/irv_wasm_read.h?raw'
import type { SlotDescription } from '../../patch/slot'
import { RunFailure } from '../wasm/failures'
import type { GameModule } from '../wasm/game'
import { readLiveLayout } from '../wasm/live'
import { createShared, writeOpening, writeStatus } from '../wasm/protocol'
import { liveSide, partsWritten } from '../wasm/live-channel'
import { readReadIds } from '../wasm/reads'
import { type Built, type Picked, type Run, startRun, stopRun, watchRun } from '../wasm/run'
import { EMERALD } from './emerald-words'
import { runChannel } from './run-channel'

// The run is a fake: run.ts starts a worker, which no spec has.
vi.mock('../wasm/run', () => ({ startRun: vi.fn(), stopRun: vi.fn(), watchRun: vi.fn() }))

const control = () => createShared(2).control
const fresh = (): Run => ({ failure: undefined, control: new Int32Array(control()) }) as Run
let RUN = fresh()
const STREAM = new Uint8Array(10)
const BUILT = { slot: { capacity: 30 } as SlotDescription } as Built
const SOUND = { reason: 'silent for the spec', words: '' }

beforeEach(() => {
  vi.clearAllMocks()
  RUN = fresh()
  vi.mocked(startRun).mockReturnValue(RUN)
})

const opened = () => {
  const failed = vi.fn()
  return { ...runChannel({ built: BUILT, sound: () => SOUND, failed }), failed }
}

/** What the run was started with. */
function picked(): Picked & { live: ArrayBufferLike } {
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

  // Scene: a battle past turn 1, which the game goes to out of sight (#260).
  it('hands the run its opening, and says while the game plays it', () => {
    const { channel } = opened()
    expect(channel.opening()).toBe(false)
    channel.start(STREAM, 12)
    expect(picked().opening).toBe(12)
    writeOpening(RUN.control, 12)
    expect(channel.opening()).toBe(true)
    writeOpening(RUN.control, 0)
    expect(channel.opening()).toBe(false)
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

  it('shows the module’s outcome as the worker mirrors it, and none before a run', () => {
    const { channel, outcome } = opened()
    expect(outcome()).toBe('none')
    channel.start(STREAM)
    const layout = readLiveLayout(liveHeader)
    const ids = readReadIds(readsHeader)
    const module = {
      HEAPU8: new Uint8Array(layout.size),
      _IrvWasm_Live: () => 0,
      _IrvWasm_Outcome: () => ids.outcomes.nearWon,
    } as unknown as GameModule
    liveSide(picked().live, layout, BUILT.slot, ids).beforeTick(module)
    expect(outcome()).toBe('nearWon')
  })

  it('shows both parties as the worker saw them at a menu, and none before a run (#261)', () => {
    const { channel, parties } = opened()
    expect(parties()).toBeUndefined()
    channel.start(STREAM)
    expect(parties()).toBeUndefined()
    const layout = readLiveLayout(liveHeader)
    const ids = readReadIds(readsHeader)
    const memory = new Uint8Array(layout.size)
    new DataView(memory.buffer).setUint16(layout.offsets.menu, 1, true)
    memory[layout.offsets.state] = layout.states.open
    const module = {
      HEAPU8: memory,
      _IrvWasm_Live: () => 0,
      _IrvWasm_Outcome: () => ids.outcomes.none,
      _IrvWasm_PartyValue: () => 7,
    } as unknown as GameModule
    liveSide(picked().live, layout, BUILT.slot, ids).beforeTick(module)
    expect(parties()?.menu).toBe(1)
    expect(parties()?.far[5]).toEqual({ species: 7, level: 7, hp: 7, maxHp: 7, status: 7 })
  })

  // Scene: the interpreter refused a part, stopped on its refusal screen and set `error`; it never
  // reaches `finished`.
  it('counts a refusal of the interpreter as a failed run, once', () => {
    const { channel, failed } = opened()
    channel.start(STREAM)
    const refused = { done: 1, total: 2, turn: 1, error: 1, finished: false, playing: false }
    writeStatus(RUN.control, 5, refused)
    expect(channel.finished()).toBe(true)
    expect(channel.finished()).toBe(true)
    expect(failed).toHaveBeenCalledTimes(1)
    const [failure] = failed.mock.calls[0] as [RunFailure]
    expect(failure).toBeInstanceOf(RunFailure)
    expect(failure.message).toBe(EMERALD.refused)
    expect(RUN.failure).toBe(EMERALD.refused)
  })

  // Scene: the worker failed and the module's `error` word is set as well: one report, the first.
  it('reports a worker failure and a set error word once', () => {
    const { channel, failed } = opened()
    channel.start(STREAM)
    RUN.failure = 'the worker stopped'
    writeStatus(RUN.control, 5, {
      done: 1,
      total: 2,
      turn: 1,
      error: 1,
      finished: false,
      playing: false,
    })
    expect(channel.finished()).toBe(true)
    expect(failed).not.toHaveBeenCalled()
    expect(RUN.failure).toBe('the worker stopped')
  })

  // Scene: the player pressed Join my battle again; the new run has its own status.
  it('reports nothing for the next run', () => {
    const { channel, failed } = opened()
    channel.start(STREAM)
    const quiet = { done: 0, total: 2, turn: 0, error: 0, finished: false, playing: true }
    writeStatus(RUN.control, 6, quiet)
    expect(channel.finished()).toBe(false)
    expect(failed).not.toHaveBeenCalled()
  })

  it('passes on the run’s failure and stops the run', () => {
    const { channel, stop, failed } = opened()
    channel.start(STREAM)
    expect(watchRun).toHaveBeenCalledWith(RUN, failed)
    stop()
    expect(stopRun).toHaveBeenCalledWith(RUN)
  })
})
