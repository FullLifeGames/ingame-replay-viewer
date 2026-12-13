import type { PRNG } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { LIVE_TEAMS, LiveGame, setOf } from '../src/gen5/backend/live-testing'
import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import { clientOf, monIdOf } from '../src/gen5/backend/slots'
import { menuOf } from '../src/gen5/live-round'
import type { Menu } from '../src/gen5/menu'
import type { Player } from '../src/script/types'
import {
  battleOf,
  PRACTICE_SCENES,
  PracticeBattle,
  practicePick,
  practicePrng,
  sceneDue,
} from './gen5-live-practice-picks'

/** The pick of `player` at its open menu, made in the battle; none while it waits or chose. */
function answered(game: LiveGame, player: Player, prng: PRNG) {
  const { request } = game.live[player]
  const menu = request && menuOf(request)
  const side = game.battle.sides[player === 'p1' ? 0 : 1]
  if (request === undefined || menu === undefined || side.isChoiceDone()) return undefined
  const { choice } = practicePick(request, prng)
  expect(game.battle.choose(player, choice), `${player} ${choice}`).toBe(true)
  return { choice, menu }
}

/** A battle of the sample sets played to its end by the practice run's picks on both sides; the
 * near player's choices and the menus they answered, in order. */
function playedBy(seed: number): { choices: string[]; menus: Set<Menu>; game: LiveGame } {
  const game = new LiveGame(LIVE_TEAMS)
  const prngs: Record<Player, PRNG> = { p1: practicePrng(seed), p2: practicePrng(seed + 50) }
  for (const player of ['p1', 'p2'] as const) game.battle.choose(player, 'team 1')
  game.battle.sendUpdates()
  const choices: string[] = []
  const menus = new Set<Menu>()
  for (let round = 0; round < 300 && !game.battle.ended; round += 1) {
    const near = answered(game, 'p1', prngs.p1)
    answered(game, 'p2', prngs.p2)
    if (near !== undefined) {
      choices.push(near.choice)
      menus.add(near.menu)
    }
    game.battle.sendUpdates()
  }
  return { choices, menus, game }
}

// Scene: at each of the near player's menus, the practice run picks in the game by its seed, and
// Showdown must take the pick.
describe('practicePick', () => {
  const run = playedBy(3)

  it('picks a choice Showdown takes at each kind of request, to the battle’s end', () => {
    expect(run.game.battle.ended).toBe(true)
    expect(run.menus.has('turn')).toBe(true)
    expect(run.menus.has('fainted')).toBe(true)
  })

  it('follows its seed', () => {
    expect(playedBy(3).choices).toEqual(run.choices)
    expect(playedBy(4).choices).not.toEqual(run.choices)
  })
})

// Scene: the practice run plays the Showdown tab's scenes at a turn's menu, each from its turn on.
describe('sceneDue', () => {
  it('names each scene’s turn, in order', () => {
    expect(PRACTICE_SCENES.map(({ scene, turn }) => `${scene} ${String(turn)}`)).toEqual([
      'reload 2',
      'closed 4',
      'crashed 6',
      'showdownFirst 8',
    ])
  })

  it('gives the first scene not played whose turn came, at a turn’s menu alone', () => {
    expect(sceneDue('turn', 1, new Set())).toBeUndefined()
    expect(sceneDue('turn', 2, new Set())).toBe('reload')
    expect(sceneDue('fainted', 5, new Set())).toBeUndefined()
    expect(sceneDue('turn', 5, new Set(['reload']))).toBe('closed')
    expect(sceneDue('turn', 7, new Set(['reload']))).toBe('closed')
    const all = new Set(PRACTICE_SCENES.map(({ scene }) => scene))
    expect(sceneDue('turn', 9, all)).toBeUndefined()
  })
})

const HEAD = '|init|battle\n|title|p1 vs. p2\n'

/** The near player's messages as the Showdown tab holds them from its join on. */
const joined = (game: LiveGame) => {
  const [first = '', ...rest] = game.messages.p1
  return [`${HEAD}${first}`, ...rest]
}

/** The practice battle from the first list of `messages` that makes it ready, and its length. */
function readyFrom(messages: readonly string[]): { battle: PracticeBattle; at: number } {
  for (let at = 1; at <= messages.length; at += 1) {
    const battle = PracticeBattle.ready(messages.slice(0, at), 'battle-gen5ou-1')
    if (battle !== undefined) return { battle, at }
  }
  throw new Error('the messages never make the battle ready')
}

// Scene: at each menu the run compares both parties in main RAM with the request and the backend.
describe('PracticeBattle', () => {
  const { game } = playedBy(3)
  const messages = joined(game)

  it('waits for the first menu, then gives both parties’ orders there', () => {
    const { battle, at } = readyFrom(messages)
    expect(PracticeBattle.ready(messages.slice(0, at - 1), 'battle-gen5ou-1')).toBeUndefined()
    expect(battle.turn()).toBe(1)
    const { request, near, far } = battle.orders(REPLAY_NUMBERS)
    expect(request).toEqual(LIVE_TEAMS.p1.map(({ species }) => species))
    const { monIds, single } = REPLAY_NUMBERS.battle
    const ids = (side: 'near' | 'far') =>
      [0, 1, 2, 3, 4, 5].map((slot) => monIdOf(monIds, clientOf(single, side), slot))
    expect(near).toEqual(ids('near'))
    expect(far).toEqual(ids('far'))
  })

  it('keeps the log the game holds through a reloaded list', () => {
    const { battle, at } = readyFrom(messages)
    battle.update(messages.slice(0, at + 8))
    expect(battle.played()).toBe(battleOf(messages.slice(0, at + 8)).log)
    expect(battle.ended()).toBe(false)
    const reloaded = [`${HEAD}${game.live.p1.log}`]
    battle.update(reloaded)
    expect(battle.played()).toBe(battleOf(messages).log)
    battle.update(reloaded)
    expect(battle.played()).toBe(battleOf(messages).log)
    expect(battle.ended()).toBe(true)
    expect(battle.turn()).toBeGreaterThan(5)
  })

  // Scene: the player switches to Zoroark, which the log calls Scizor, and the tab reloads (#199).
  it('follows the player’s Zoroark by the requests', () => {
    const zoroark = setOf('Zoroark', ['Night Daze'], { ability: 'Illusion' })
    const [starmie, , scizor] = LIVE_TEAMS.p1
    const p1 = [starmie, zoroark, scizor].flatMap((set) => set ?? [])
    const own = new LiveGame({ p1, p2: [setOf('Ferrothorn', ['Protect'])] })
    const choose = (near: string) => {
      for (const choice of [own.battle.choose('p1', near), own.battle.choose('p2', 'default')])
        expect(choice).toBe(true)
      own.battle.sendUpdates()
    }
    choose('team 1')
    const { battle: followed } = readyFrom(joined(own))
    choose('switch 2')
    followed.update(joined(own))
    const [zero = -1, one = -1, two = -1] = [0, 1, 2].map((slot) =>
      monIdOf(REPLAY_NUMBERS.battle.monIds, clientOf(REPLAY_NUMBERS.battle.single, 'near'), slot),
    )
    const there = { request: ['Zoroark', 'Starmie', 'Scizor'], near: [one, zero, two] }
    expect(own.live.p1.log).toContain('|switch|p1a: Scizor|')
    expect(followed.orders(REPLAY_NUMBERS)).toMatchObject(there)
    followed.update([`${HEAD}${own.live.p1.log}`])
    expect(followed.orders(REPLAY_NUMBERS).near).toEqual(there.near)
  })
})
