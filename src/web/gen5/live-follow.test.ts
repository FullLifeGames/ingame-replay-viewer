import { describe, expect, it } from 'vitest'

import { LIVE_TEAMS, LiveGame } from '../../gen5/backend/live-testing'
import { REPLAY_NUMBERS as NUMBERS } from '../../gen5/backend/replay.fixtures'
import { LiveFollow } from './live-follow'

// Every number of the game is invented (replay.fixtures.ts). The battles run in @pkmn/sim.

const ROOM = 'battle-gen5customgame-1'

/** A page's follower that hears p1's messages of `game`, one at a time. */
function follower(game: LiveGame) {
  const follow = new LiveFollow()
  let fed = 0
  const feed = (count = Number.POSITIVE_INFINITY) => {
    for (const text of game.messages.p1.slice(fed, fed + count)) {
      const before = follow.receive(ROOM, text)
      follow.follow(before, NUMBERS)
      fed += 1
    }
  }
  return { follow, feed }
}

const choose = (game: LiveGame, p1: string, p2: string) => {
  expect([game.battle.choose('p1', p1), game.battle.choose('p2', p2)]).toEqual([true, true])
  game.battle.sendUpdates()
}

describe('LiveFollow', () => {
  // Scene: both players agree on a tie; Showdown writes `|tie` with no second pipe.
  it('knows that a tied battle has ended', () => {
    const game = new LiveGame(LIVE_TEAMS)
    const { follow, feed } = follower(game)
    choose(game, 'team 1', 'team 1')
    feed()
    follow.take()
    expect(follow.ended()).toBe(false)
    game.battle.tie()
    game.battle.sendUpdates()
    feed()
    expect(follow.battle.log).toMatch(/\n\|tie\n$/)
    follow.take()
    expect(follow.ended()).toBe(true)
  })
})
