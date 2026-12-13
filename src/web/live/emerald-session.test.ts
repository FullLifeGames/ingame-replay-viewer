import { describe, expect, it } from 'vitest'

import { Gen9Game } from '../../gen3/live-sim-testing'
import { RunFailure } from '../wasm/failures'
import type { Built, Run } from '../wasm/run'
import type { GameChannel } from './emerald-play'
import { newSession, type RunHandle } from './emerald-session'
import { ROOM, teams } from './emerald-testing'

/** A session whose run is a stand-in, and the things it was asked. */
function sessionAt(turn1 = true) {
  const said: string[] = []
  const fails: RunFailure[] = []
  let report: (failure: RunFailure) => void = () => undefined
  let stopped = 0
  const channel: GameChannel = {
    start: () => undefined,
    append: () => undefined,
    close: () => undefined,
    mirror: () => ({ menu: 0, state: 'idle', end: 'none', slot: 0, tera: false }),
  }
  const run = { failure: undefined } as unknown as Run
  const session = newSession({
    say: (line) => {
      said.push(line)
    },
    chose: () => undefined,
    open: (_built, failed): RunHandle => {
      report = failed
      return {
        channel,
        run: () => run,
        stop: () => {
          stopped += 1
        },
      }
    },
    failed: (failure) => {
      fails.push(failure)
    },
  })
  const game = new Gen9Game(teams(), 'gen9ou')
  if (turn1) game.choose('team 1', 'team 1')
  for (const text of game.messages.p1) session.player.receive(ROOM, text)
  session.attach({} as Built)
  const fail = (f: RunFailure): void => {
    report(f)
  }
  return { session, said, fails, game, fail, stopped: () => stopped }
}

describe('a session of the Emerald page (#193)', () => {
  it('is active while its battle plays', () => {
    expect(sessionAt().session.active()).toBe(true)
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
})
