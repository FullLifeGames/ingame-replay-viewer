import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import type { SlotDescription } from '../../patch/slot'
import type { RunFailure } from '../wasm/failures'
import { createShared, writeStatus } from '../wasm/protocol'
import { type Built, type Run, startRun, stopRun, watchRun } from '../wasm/run'
import { ROOM, teams } from './emerald-testing'
import { newSession } from './emerald-session'
import { EMERALD } from './emerald-words'
import { runChannel } from './run-channel'

// The run is a fake: run.ts starts a worker. The channel is the real one.
vi.mock('../wasm/run', () => ({ startRun: vi.fn(), stopRun: vi.fn(), watchRun: vi.fn() }))

const BUILT = { slot: { capacity: 4000 } as SlotDescription } as Built
const SOUND = { reason: 'silent for the spec', words: '' }
const STATUS = { done: 1, total: 9, turn: 2, finished: false, playing: true }

let run: Run

beforeEach(() => {
  vi.clearAllMocks()
  run = { failure: undefined, control: new Int32Array(createShared(2).control) } as Run
  vi.mocked(startRun).mockReturnValue(run)
})

/** A session on the real channel, at turn 1 of a battle that goes on. */
function playing() {
  const failures: RunFailure[] = []
  const session = newSession({
    say: () => undefined,
    chose: () => undefined,
    notShown: () => undefined,
    open: (built, failed) => runChannel({ built, sound: () => SOUND, failed }),
    failed: (failure) => failures.push(failure),
  })
  const game = new Gen9Game({ ...teams(), p2: [setOf('Snorlax', ['Splash'])] }, 'gen9ou')
  game.choose('team 1', 'team 1')
  for (const text of game.messages.p1) session.player.receive(ROOM, text)
  session.attach(BUILT)
  return { session, failures }
}

describe('a part the game refuses in the middle of a battle (#194)', () => {
  // Scene: the interpreter refused a part at turn 5; the battle's END is not appended yet.
  it('ends the session on the next frame, and Join opens', () => {
    const { session, failures } = playing()
    writeStatus(run.control, 100, { ...STATUS, error: 0 })
    session.player.tick()
    expect(session.active()).toBe(true)
    writeStatus(run.control, 101, { ...STATUS, error: 1 })
    session.player.tick()
    expect(session.active()).toBe(false)
    expect(failures).toHaveLength(1)
    expect(failures[0]?.message).toBe(EMERALD.refused)
  })

  it('keeps no run once the page stops the session', () => {
    const { session } = playing()
    session.stop()
    expect(stopRun).toHaveBeenCalledWith(run)
    expect(watchRun).toHaveBeenCalled()
  })
})
