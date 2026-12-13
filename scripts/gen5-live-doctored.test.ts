import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import { LiveFollow } from '../src/web/gen5/live-follow'
import { DOUBLE_SEED, DoubleRun } from './gen5-live-double-battle'
import { ALIKE_SEED, LIVE_SEED, LiveRun } from './gen5-live-battle'
import type { RunBase } from './gen5-live-run'

const ROOM = 'battle-gen5customgame-1'

/** The run's messages through the page's follower, as the add-on feeds them, then the doctored one. */
function doctoredFollow(run: RunBase<string> & { next(): unknown; send: unknown }) {
  const follow = new LiveFollow()
  let fed = 0
  const feed = () => {
    const seen = run.game.messages.p1
    for (; fed < seen.length; fed += 1) {
      follow.receive(ROOM, seen[fed] ?? '')
      follow.follow(REPLAY_NUMBERS)
      follow.take()
    }
  }
  feed()
  return { follow, feed }
}

const playOut = (run: LiveRun | DoubleRun, feed: () => void) => {
  for (let act = run.next(); act !== undefined; act = run.next()) {
    const choice = 'instead' in act ? act.instead.choice : act.option.choice
    run.send(choice)
    feed()
  }
}

// Scene: after the battle's end the run sends the whole log again with an earlier line changed; the
// page must stop. The backend keeps the far side's HP in whole percent, so a change of one HP that
// stays in the same percent changes no block and the page rightly goes on.
describe('the doctored message', () => {
  const runs: [string, () => LiveRun | DoubleRun][] = [
    ['the single', () => new LiveRun(LIVE_SEED)],
    ['the run with two alike and a Zoroark', () => new LiveRun(ALIKE_SEED, true)],
    ['the double', () => new DoubleRun(DOUBLE_SEED)],
  ]
  it.each(runs)(
    'changes a block of %s, which the follower refuses',
    (_, make) => {
      const run = make()
      const { follow, feed } = doctoredFollow(run)
      playOut(run, feed)
      follow.receive(ROOM, run.doctored())
      expect(() => {
        follow.follow(REPLAY_NUMBERS)
      }).toThrow(/log changed block|changed/i)
    },
    120_000,
  )

  it('changes one line alone', () => {
    const run = new DoubleRun(DOUBLE_SEED)
    const { feed } = doctoredFollow(run)
    playOut(run, feed)
    const a = run.game.live.p1.log.split('\n')
    const b = run.doctored().split('\n').slice(1)
    expect(a.filter((line, i) => line !== b[i])).toHaveLength(1)
  }, 120_000)
})
