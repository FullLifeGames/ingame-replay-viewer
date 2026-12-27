// A page that comes to a running battle late, with the first request that it kept or with the log
// alone (#260): it follows the battle from its first request in one pass, never guesses who came in,
// and keeps no request that it rebuilt.
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { LiveGame, setOf } from '../../gen5/backend/live-testing'
import { gen5 } from '../../gen5/backend/names'
import { REPLAY_NUMBERS as NUMBERS } from '../../gen5/backend/replay.fixtures'
import { FirstUnknownError } from '../../live/first-unknown'
import { firstKept, type FirstKept } from '../live/first-kept'
import { LiveFollow } from './live-follow'

// Every number of the game is invented (replay.fixtures.ts). The battles run in @pkmn/sim.

const ROOM = 'battle-gen5customgame-1'
const splash = (name: string, hp = 31) =>
  setOf(name, ['Splash'], {
    ability: 'Pressure',
    gender: gen5.species.get(name)?.gender ?? 'M',
    ivs: { hp, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
  })
const ZOROARK = { ...splash('Zoroark'), ability: 'Illusion' }
const FOES = [splash('Tyranitar'), splash('Ferrothorn')]

/** A tab's store. */
function tabStore(): FirstKept {
  const kept = new Map<string, string>()
  return firstKept(() => ({
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  }))
}

/** A page whose tab keeps its first requests in `kept`. */
function pageOf(game: LiveGame, kept: FirstKept) {
  const follow = new LiveFollow(kept)
  const news = () => {
    follow.rejoin(ROOM, game.live.p1)
    follow.follow(NUMBERS)
  }
  return { follow, news }
}

/** A battle of `p1` with a page that played along through `turns`, and its tab's store. */
function along(p1: PokemonSet[], turns: readonly string[]) {
  const game = new LiveGame({ p1, p2: FOES })
  const kept = tabStore()
  const { follow, news } = pageOf(game, kept)
  for (const [mine, theirs] of [['team 1', 'team 1'], ...turns.map((turn) => [turn, 'move 1'])]) {
    expect([game.battle.choose('p1', mine ?? ''), game.battle.choose('p2', theirs ?? '')]).toEqual([
      true,
      true,
    ])
    game.battle.sendUpdates()
    news()
  }
  return { game, kept, follow }
}

const THERE_AND_BACK = ['switch 2', 'switch 2', 'move 1']

describe('what the page keeps for a reload', () => {
  const team = [splash('Mew'), splash('Starmie')]

  it('is the first request that the server sent', () => {
    const { game, kept } = along(team, ['switch 2'])
    pageOf(game, kept).news()
    expect(kept.read(ROOM).first).toEqual(
      game.seen.p1.find(({ request }) => request?.requestType === 'move')?.request,
    )
  })

  // Scene: the page heard turn 1 and the player picked the game file at turn 3. The log alone does
  // not say which berry Natural Gift took.
  it('is the one it heard at turn 1, before the game file came', () => {
    const gift = { ...splash('Mew'), moves: ['Natural Gift', 'Splash'], item: 'Oran Berry' }
    const game = new LiveGame({ p1: [gift, splash('Starmie')], p2: FOES })
    for (const [mine, theirs] of [
      ['team 1', 'team 1'],
      ['move 1', 'move 1'],
      ['move 2', 'move 1'],
    ]) {
      game.battle.choose('p1', mine ?? '')
      game.battle.choose('p2', theirs ?? '')
      game.battle.sendUpdates()
    }
    const follow = new LiveFollow(tabStore())
    for (const message of game.messages.p1) follow.receive(ROOM, message)
    follow.follow(NUMBERS)
    expect(follow.turn()).toBe(3)
    expect(follow.first?.request).toEqual(
      game.seen.p1.find(({ request }) => request?.requestType === 'move')?.request,
    )
  })

  // Scene: the page came late, and the player reloads the tab again some turns later.
  it('is never one that it read from the log', () => {
    const { game } = along(team, ['switch 2'])
    const kept = tabStore()
    const { follow, news } = pageOf(game, kept)
    news()
    expect(follow.first?.request.requestType).toBe('move')
    expect(kept.read(ROOM)).toEqual({})
  })
})

describe('a reload with the first request kept', () => {
  // Scene: Zoroark was out as Starmie and is back on the bench, and both have as many HP.
  it('gives up where an own disguise can have been the other', () => {
    const { game, kept, follow } = along(
      [splash('Mew'), ZOROARK, splash('Starmie')],
      THERE_AND_BACK,
    )
    expect(follow.near().species).toEqual(['Mew', 'Zoroark', 'Starmie'])
    const { news } = pageOf(game, kept)
    expect(news).toThrow(new FirstUnknownError('disguise', 'Zoroark'))
    // The page that says so does not follow the battle by the first guess after it either.
    expect(news).toThrow(new FirstUnknownError('disguise', 'Zoroark'))
  })

  it('tells them apart by the most HP', () => {
    const team = [splash('Mew'), ZOROARK, splash('Starmie', 20)]
    const { game, kept, follow } = along(team, THERE_AND_BACK)
    const late = pageOf(game, kept)
    late.news()
    expect(late.follow.replay?.blocks).toEqual(follow.replay?.blocks)
  })

  it('gives up on two alike with as many HP', () => {
    const { game, kept } = along(
      [splash('Mew'), splash('Starmie'), splash('Starmie')],
      THERE_AND_BACK,
    )
    expect(pageOf(game, kept).news).toThrow(new FirstUnknownError('alike', 'Starmie'))
  })
})
