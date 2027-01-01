// The teams and the turns of the run with the sceneries in Showdown's battle room (#273,
// gen5-room-scenery.ts). In four turns whatever the server rolls, the battle comes to hold what a
// change of the scenery could harm: a sandstorm, a foe burnt by its own Flame Orb with a raised
// stat, hazards on both sides, a U-turn's party list and a foe in the air at Red's menu. The rest of
// both teams stands at level 1 and never comes in.
import { Teams } from '@pkmn/sim'
import type { PokemonSet } from '@pkmn/sim'

import { PRACTICE_FORMAT } from '../src/web/practice/live-names.ts'
import { HELD_SETS } from './gen5-room-held.ts'
import type { PackedTeam } from './live-teams.ts'

const FULL = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }

type Own = Pick<PokemonSet, 'species' | 'ability' | 'item' | 'moves'>

const member = (own: Own, evs: Partial<PokemonSet['evs']>): PokemonSet => ({
  ...{ ...own, name: own.species, nature: 'Serious', gender: '', level: 100 },
  evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...evs },
  ivs: FULL,
})

const [, , ...rest] = HELD_SETS

export const RED_SETS: readonly PokemonSet[] = [
  member(
    {
      species: 'Flygon',
      ability: 'Levitate',
      item: 'Leftovers',
      moves: ['Sandstorm', 'U-turn', 'Earthquake', 'Roost'],
    },
    { hp: 252, spe: 252 },
  ),
  member(
    {
      species: 'Ferrothorn',
      ability: 'Iron Barbs',
      item: 'Leftovers',
      moves: ['Stealth Rock', 'Curse', 'Protect'],
    },
    { hp: 252, def: 252 },
  ),
  ...rest,
]

export const BLUE_SETS: readonly PokemonSet[] = [
  member(
    {
      species: 'Skarmory',
      ability: 'Sturdy',
      item: 'Flame Orb',
      moves: ['Swords Dance', 'Spikes', 'Fly', 'Roost'],
    },
    { hp: 252, def: 252 },
  ),
  ...HELD_SETS.slice(0, 1),
  ...rest,
]

const teamOf = (name: string, sets: readonly PokemonSet[]): PackedTeam => ({
  name,
  format: PRACTICE_FORMAT,
  team: Teams.pack([...sets]),
})

export const SCENERY_TEAMS = {
  red: teamOf('Sceneries', RED_SETS),
  blue: teamOf('Foe of the sceneries', BLUE_SETS),
}

/** The picks of the first battle's turns by the moves' IDs. Red's U-turn brings in the second of
 * its team. */
export const SCENERY_TURNS = [
  { red: 'sandstorm', blue: 'swordsdance' },
  { red: 'uturn', blue: 'spikes' },
  { red: 'stealthrock', blue: 'fly' },
  { red: 'curse', blue: 'fly' },
] as const
