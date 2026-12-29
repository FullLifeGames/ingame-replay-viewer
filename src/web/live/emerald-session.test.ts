import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { RunFailure } from '../wasm/failures'
import type { Built, Run } from '../wasm/run'
import type { GameChannel } from './emerald-parts'
import { newSession, type RunHandle } from './emerald-session'
import { ROOM, teams } from './emerald-testing'

/** A session whose run is a stand-in, and the things it was asked. */
const PARTIES = { menu: 1, near: [], far: [] }

function sessionAt(turn1 = true, p2 = teams().p2) {
  const said: string[] = []
  /** The size of each list the page got. */
  const listed: number[] = []
  const fails: RunFailure[] = []
  let report: (failure: RunFailure) => void = () => undefined
  let stopped = 0
  let over = false
  const channel: GameChannel = {
    start: () => undefined,
    opening: () => false,
    append: () => undefined,
    close: () => undefined,
    mirror: () => ({ menu: 0, state: 'idle', end: 'none', slot: 0, gimmick: false, target: 0 }),
    finished: () => over,
    played: () => 0,
  }
  const run = { failure: undefined } as unknown as Run
  const session = newSession({
    say: (line) => {
      said.push(line)
    },
    chose: () => undefined,
    notShown: (rows) => {
      listed.push(rows.length)
    },
    open: (_built, failed): RunHandle => {
      report = failed
      return {
        channel,
        run: () => run,
        outcome: () => (over ? 'farWon' : 'none'),
        parties: () => (over ? PARTIES : undefined),
        stop: () => {
          stopped += 1
        },
      }
    },
    failed: (failure) => {
      fails.push(failure)
    },
  })
  const game = new Gen9Game({ ...teams(), p2 }, 'gen9ou')
  if (turn1) game.choose('team 1', 'team 1')
  for (const text of game.messages.p1) session.player.receive(ROOM, text)
  session.attach({} as Built)
  const fail = (f: RunFailure): void => {
    report(f)
  }
  const finish = (): void => {
    over = true
  }
  return { session, said, listed, fails, game, fail, finish, stopped: () => stopped }
}

describe('a session of the Emerald page (#193)', () => {
  it('hands on the outcome of its game, and none without a game (#194)', () => {
    const { session, finish } = sessionAt()
    expect(session.outcome()).toBe('none')
    finish()
    expect(session.outcome()).toBe('farWon')
    const unopened = newSession({
      say: () => undefined,
      chose: () => undefined,
      notShown: () => undefined,
      open: () => {
        throw new Error('no dump was picked')
      },
      failed: () => undefined,
    })
    expect(unopened.outcome()).toBe('none')
  })

  it('hands on the parties of its game, and none without a game (#261)', () => {
    const { session, finish } = sessionAt()
    expect(session.parties()).toBeUndefined()
    finish()
    expect(session.parties()).toBe(PARTIES)
  })

  it('is active while its battle plays', () => {
    expect(sessionAt().session.active()).toBe(true)
  })

  // Scene: the last move won the battle; the game still plays it out.
  it('stays active until the game finished its END', () => {
    const { session, game, finish } = sessionAt(true, [setOf('Gengar', ['Splash'], 1)])
    const before = game.messages.p1.length
    game.choose('move 1', 'move 1')
    for (const text of game.messages.p1.slice(before)) session.player.receive(ROOM, text)
    expect(session.player.progress().phase).toBe('playing')
    expect(session.active()).toBe(true)
    finish()
    expect(session.active()).toBe(false)
  })

  // Scene: the worker failed after the game began. The page shows the failure's sentence.
  it('counts as over once its run failed, and tells the page', () => {
    const { session, fails, fail } = sessionAt()
    const failure = new RunFailure({ kind: 'write', line: 'The game stopped.' })
    fail(failure)
    expect(fails).toEqual([failure])
    expect(session.active()).toBe(false)
  })

  it('leaves its lines unwritten after the failure, so the failure stays on the page', () => {
    const { session, said, fail } = sessionAt()
    fail(new RunFailure({ kind: 'write', line: 'The game stopped.' }))
    const before = said.length
    session.player.receive(ROOM, '|win|Bob')
    expect(said.length).toBe(before)
  })

  // Scene: the game stopped, and the battle goes on in the Showdown tab to its end.
  it('hands the page no list after the failure', () => {
    const { session, listed, fail } = sessionAt()
    const before = listed.length
    expect(before).toBeGreaterThan(0)
    fail(new RunFailure({ kind: 'write', line: 'The game stopped.' }))
    session.player.receive(ROOM, '|win|Bob')
    expect(listed).toHaveLength(before)
  })
})
