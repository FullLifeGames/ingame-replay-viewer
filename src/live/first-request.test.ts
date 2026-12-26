// The battle at its first request, rebuilt from a later one (#260), against battles of
// @pkmn/sim: what the page would have had there, member by member. The far side answers by seed.
import type { Protocol } from '@pkmn/protocol'
import { PRNG } from '@pkmn/sim'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../gen3/live-sim-testing'
import type { Player } from '../script/types'
import type { LiveBattle } from './battle'
import { placesOf } from './answer'
import { choiceOf, drawPick, placePicks } from './draw'
import { firstBattle } from './first-request'

const SINGLE = 'gen5customgame'
const DOUBLE = 'gen5doublescustomgame'
type Seed = `${number},${number},${number},${number}`

const PLAYERS: readonly Player[] = ['p1', 'p2']

const own = (name: string, moves: readonly string[], rest: Partial<PokemonSet> = {}) => ({
  ...setOf(name, moves),
  ...rest,
})

const TEAM = [
  own('Scizor', ['U-turn', 'Bullet Punch', 'Return', 'Trick'], { item: 'Leftovers' }),
  own('Starmie', ['Hydro Pump', 'Hidden Power', 'Rapid Spin', 'Recover'], { item: 'Sitrus Berry' }),
  own('Golem', ['Earthquake', 'Explosion', 'Rock Slide', 'Curse'], { item: 'Rock Gem', level: 88 }),
  own('Alakazam', ['Psychic', 'Ally Switch', 'Shadow Ball', 'Protect'], { item: 'Focus Sash' }),
  own('Blissey', ['Seismic Toss', 'Toxic', 'Soft-Boiled', 'Helping Hand'], { gender: 'F' }),
  own('Gengar', ['Curse', 'Thief', 'Sludge Bomb', 'Taunt'], { ability: 'Levitate' }),
]
const FOES = [
  own('Skarmory', ['Whirlwind', 'Brave Bird', 'Roost', 'Spikes'], { item: 'Rocky Helmet' }),
  own('Tyranitar', ['Crunch', 'Knock Off', 'Dragon Tail', 'Rock Slide'], { item: 'Lum Berry' }),
  own('Snorlax', ['Body Slam', 'Earthquake', 'Thief', 'Rest']),
  own('Alakazam', ['Trick', 'Psychic', 'Encore', 'Recover'], { item: 'Choice Scarf' }),
]

/** A random answer for `request`, of a single or a double. */
function draw(request: Protocol.Request, sample: Parameters<typeof drawPick>[1]) {
  if (placesOf(request) > 1) return drawPick(request, sample)?.choice
  return choiceOf(request, [sample(placePicks(request, 0))])
}

/** Every request of `p1`'s after the first one, as a tab that reloaded there has the battle, with the
 * first one as the page of a battle from its start has it. */
function played(p1: PokemonSet[], format: string, seed: number) {
  const game = new Gen9Game({ p1, p2: FOES }, format, `${String(seed)},2,3,4` as Seed)
  const prng = new PRNG(`${String(seed)},5,6,7` as Seed)
  game.choose('team 1', 'team 1')
  const first = game.live.p1
  const later: LiveBattle[] = []
  const keep = () => {
    const now = game.live.p1
    const last = later.at(-1) ?? first
    if (now.request !== undefined && now.request.rqid !== last.request?.rqid) later.push(now)
  }
  const sample = <T>(list: readonly T[]): T => prng.sample(list)
  const answer = (player: Player) => {
    for (let tries = 0; tries < 30 && game.waitsFor(player); tries += 1) {
      const { request } = game.live[player]
      const choice = request && draw(request, sample)
      if (choice !== undefined) game.offer(player, choice)
      keep()
    }
  }
  for (let round = 0; round < 60 && game.winner === undefined; round += 1) {
    for (const player of PLAYERS) answer(player)
  }
  return { first, later }
}

/** What a game's start reads of the first request. */
function startOf({ log, player, request }: LiveBattle) {
  if (request?.requestType !== 'move') throw new Error('no request for a move')
  const moves = request.active.map((shown) =>
    shown?.moves.map((move) => ({ ...move, move: '', name: '', id: move.id.replace(/\d+$/, '') })),
  )
  const party = request.side.pokemon.map((mon) => ({ ...mon, ability: undefined }))
  return { log, player, moves, party }
}

describe.each([
  { kind: 'a single', format: SINGLE, seeds: [1, 2, 3, 4, 5, 6] },
  { kind: 'a double', format: DOUBLE, seeds: [1, 2, 3, 4, 5, 6] },
])('the first request of $kind from each later one', ({ format, seeds }) => {
  const battles = seeds.map((seed) => ({ seed, ...played(TEAM, format, seed) }))

  it('gives the party of the start: its order, items, HP, stats and moves', () => {
    for (const { seed, first, later } of battles) {
      expect(later.length).toBeGreaterThan(5)
      for (const now of later) {
        const at = { seed, rqid: now.request?.rqid }
        expect({ at, start: startOf(firstBattle(now)) }).toEqual({ at, start: startOf(first) })
      }
    }
  })

  it('met what moves a party about, and what takes an item', () => {
    const logs = battles.map(({ later }) => later.at(-1)?.log ?? '').join('')
    const double = format === DOUBLE
    for (const line of ['drag|p1', 'faint|p1', '-enditem|p1', ...(double ? ['swap|p1'] : [])]) {
      expect(logs).toContain(`\n|${line}`)
    }
    expect(logs).toContain('[from] U-turn')
    expect(logs).toMatch(/\n\|-item\|p1.*\[from\] move: Trick/)
    const types = battles.flatMap(({ later }) => later.map(({ request }) => request?.requestType))
    expect([...new Set(types)].sort()).toEqual(['move', 'switch', 'wait'])
  })
})
