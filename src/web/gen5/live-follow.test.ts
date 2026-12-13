import { describe, expect, it } from 'vitest'

import { LIVE_TEAMS, LiveGame, setOf } from '../../gen5/backend/live-testing'
import { gen5 } from '../../gen5/backend/names'
import { REPLAY_NUMBERS as NUMBERS } from '../../gen5/backend/replay.fixtures'
import { GameTypeRefusal } from '../../script/errors'
import { LiveFollow } from './live-follow'

// Every number of the game is invented (replay.fixtures.ts). The battles run in @pkmn/sim.

const ROOM = 'battle-gen5customgame-1'

const splash = (species: string, ivs = 31) =>
  setOf(species, ['Splash'], {
    ability: 'Pressure',
    gender: gen5.species.get(species)?.gender ?? 'M',
    ivs: { hp: ivs, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
  })
const ZOROARK = setOf('Zoroark', ['Splash'], { ability: 'Illusion' })
const FOES = [splash('Tyranitar'), splash('Ferrothorn')]

/** A page's follower that hears p1's messages of `game`, one at a time. */
function follower(game: LiveGame) {
  const follow = new LiveFollow()
  let fed = 0
  const feed = (count = Number.POSITIVE_INFINITY) => {
    for (const text of game.messages.p1.slice(fed, fed + count)) {
      follow.receive(ROOM, text)
      follow.follow(NUMBERS)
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
  // Scene: a friend challenges the player to a triple battle.
  it('refuses a triple battle by its kind', () => {
    const six = ['Starmie', 'Mew', 'Jirachi', 'Blissey'].map((species) => splash(species))
    const game = new LiveGame({ p1: six, p2: six }, 'gen5triplescustomgame')
    for (const player of ['p1', 'p2'] as const) game.battle.choose(player, 'default')
    game.battle.sendUpdates()
    expect(game.live.p1.log).toContain('|turn|1')
    expect(() => {
      follower(game).feed()
    }).toThrow(GameTypeRefusal)
  })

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

  // Scene: the player switches Zoroark in, and the log says Dragonite: the server's message with
  // the log comes first, the request after it.
  it('builds once the request says who came in', () => {
    const game = new LiveGame({ p1: [splash('Starmie'), ZOROARK, splash('Dragonite')], p2: FOES })
    const { follow, feed } = follower(game)
    choose(game, 'team 1', 'team 1')
    feed()
    expect(follow.builds).toBe(1)
    choose(game, 'switch 2', 'move 1')
    feed(1)
    expect(follow.battle.log).toContain('|switch|p1a: Dragonite|')
    expect(follow.builds).toBe(1)
    feed(1)
    expect(follow.battle.request?.requestType).toBe('move')
    expect(follow.builds).toBe(2)
    expect(follow.near().species).toEqual(['Zoroark', 'Starmie', 'Dragonite'])
  })

  // Scene: the player switches to Starmie, which no Zoroark poses as now.
  it('builds without the request where the log alone settles who came in', () => {
    const game = new LiveGame({ p1: [ZOROARK, splash('Starmie'), splash('Dragonite')], p2: FOES })
    const { follow, feed } = follower(game)
    choose(game, 'team 1', 'team 1')
    feed()
    choose(game, 'switch 2', 'move 1')
    feed(1)
    expect(follow.builds).toBe(2)
    expect(follow.near().species).toEqual(['Starmie', 'Zoroark', 'Dragonite'])
  })

  // Scene: two Skarmory on the bench, and the second one comes in first, then the first one.
  it('keeps two alike apart from the first send-in on', () => {
    const team = [splash('Starmie'), splash('Skarmory', 31), splash('Skarmory', 20)]
    const game = new LiveGame({ p1: team, p2: FOES })
    const { follow, feed } = follower(game)
    choose(game, 'team 1', 'team 1')
    feed()
    choose(game, 'switch 3', 'move 1')
    feed()
    expect(follow.near().slots).toEqual([2, 1, 0])
    choose(game, 'switch 2', 'move 1')
    feed()
    expect(follow.near().slots).toEqual([1, 2, 0])
    expect(follow.replay?.parties.player.map(({ name }) => name)).toEqual([
      'Starmie',
      'Skarmory',
      'Skarmory',
    ])
  })

  // Scene: the Showdown tab reloads while Zoroark stands as Dragonite; the server sends the whole
  // battle again, then the same request.
  it('keeps who stands there when the battle comes again', () => {
    const game = new LiveGame({ p1: [splash('Starmie'), ZOROARK, splash('Dragonite')], p2: FOES })
    const { follow, feed } = follower(game)
    choose(game, 'team 1', 'team 1')
    choose(game, 'switch 2', 'move 1')
    feed()
    follow.rejoin(ROOM, { ...follow.battle, request: undefined })
    follow.follow(NUMBERS)
    expect(follow.builds).toBe(2)
    expect(follow.near().species[0]).toBe('Zoroark')
    choose(game, 'move 1', 'move 1')
    feed()
    expect(follow.builds).toBe(3)
    expect(follow.near().species[0]).toBe('Zoroark')
  })

  // Scene: the player wins as the Pokémon that came in stands under either name: no request comes.
  it('waits no longer once the battle ends', () => {
    const game = new LiveGame({ p1: [splash('Starmie'), ZOROARK, splash('Dragonite')], p2: FOES })
    const { follow, feed } = follower(game)
    choose(game, 'team 1', 'team 1')
    feed()
    choose(game, 'switch 2', 'move 1')
    feed(1)
    expect(follow.builds).toBe(1)
    follow.receive(ROOM, '|\n|win|p1')
    follow.follow(NUMBERS)
    expect(follow.builds).toBe(2)
    expect(follow.near().species[0]).toBe('Zoroark')
  })
})
