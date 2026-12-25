// The battles of the module's runs of the gimmicks (scripts/wasm-live.ts, #252). The National Dex
// ones play the practice teams with Necrozma in the last place, which a custom rule allows. The
// Dynamax one is Gen 8 OU without its Dynamax Clause, which the page refuses at its start; the run starts its
// stream past the page. A single takes one Z-Move a battle, so each run has one kind of it.
import { Dex, type PokemonSet } from '@pkmn/sim'

import { beginLive } from '../src/gen3/live.ts'
import { buildBattleScript } from '../src/script/build.ts'
import {
  NATDEX_DOUBLES_FAR,
  NATDEX_DOUBLES_NEAR,
  NATDEX_FAR,
  NATDEX_NEAR,
  ULTRA_RULE,
  withUltra,
} from './live-teams-gen9-natdex.ts'
import { gen9Set } from './live-teams-gen9.ts'
import type { Setup } from './wasm-live-battle.ts'
import type { GimmickScene } from './wasm-live-gimmick-picks.ts'

const SINGLE: readonly GimmickScene[] = ['mega', 'ultra', 'zOut']
const DOUBLE: readonly GimmickScene[] = ['mega', 'ultra', 'zOut', 'tera', 'bothPlaces']

/** The single in which the near side's Z-Move is of `z`. */
const single = (z: 'zAttack' | 'zStatus'): Setup => ({
  format: `gen9nationaldex${ULTRA_RULE}`,
  teams: { p1: withUltra(NATDEX_NEAR), p2: NATDEX_FAR },
  gimmicks: { scenes: [...SINGLE, z] },
})

const double = (z: 'zAttack' | 'zStatus'): Setup => ({
  format: `gen9nationaldexdoubles${ULTRA_RULE}`,
  teams: { p1: withUltra(NATDEX_DOUBLES_NEAR), p2: NATDEX_DOUBLES_FAR },
  gimmicks: { scenes: [...DOUBLE, z] },
})

/** Gen 8 custom rules that allow Dynamax. Its log gives the foe's HP in percent, as the ladder's
 * does; a custom game's gives the real numbers, which round otherwise. */
export const DYNAMAX_FORMAT = 'gen8ou@@@!Dynamax Clause'

/** A set of the Gen 8 teams, which has no Tera type to say. */
const gen8Set = (
  species: string,
  kit: readonly [ability: string, item: string, nature: string],
  moves: readonly string[],
): PokemonSet => gen9Set(species, { kit, spread: [{ hp: 4, atk: 252, spe: 252 }, ''], moves })

/** A Z-Crystal does not exist in Gen 8: its holder takes Leftovers. */
const inGen8 = (sets: readonly PokemonSet[]): PokemonSet[] =>
  sets.map((set) => (Dex.items.get(set.item).zMove ? { ...set, item: 'Leftovers' } : set))

/** Charizard has the Gigantamax factor: its Fire moves are G-Max Wildfire. */
export const GEN8_NEAR: readonly PokemonSet[] = [
  {
    ...gen8Set(
      'Charizard',
      ['Blaze', 'Heavy-Duty Boots', 'Jolly'],
      ['Flare Blitz', 'Dragon Claw', 'Fly', 'Roost'],
    ),
    gigantamax: true,
  },
  ...inGen8([...NATDEX_NEAR.slice(1, 3), ...NATDEX_NEAR.slice(4, 6)]),
]

export const GEN8_FAR: readonly PokemonSet[] = inGen8(NATDEX_FAR.slice(2))

/** The first part of the stream, without the page's refusal of another generation. */
const startAnyGen: NonNullable<Setup['start']> = ({ log, player, request }) =>
  request?.requestType === 'move' ? beginLive(buildBattleScript(log, player), request) : undefined

export const GIMMICK_SETUPS: readonly (readonly [string, Setup])[] = [
  ['natdex-near', single('zAttack')],
  ['natdex-far', single('zStatus')],
  ['natdex-doubles-near', double('zAttack')],
  ['natdex-doubles-far', double('zStatus')],
  [
    'dynamax',
    {
      format: DYNAMAX_FORMAT,
      teams: { p1: GEN8_NEAR, p2: GEN8_FAR },
      preview: 'team 12345',
      start: startAnyGen,
      gimmicks: {
        scenes: ['dynamax', 'secondTurn', 'thirdTurn', 'gmaxMove'],
        holder: 'Charizard',
      },
    },
  ],
]
