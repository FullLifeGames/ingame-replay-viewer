// The simulated battle of the live run of Taunt's words and the PP under Struggle (#272, `--taunt`):
// gen5-live-transform-battle.ts's run with its own teams and the steps of gen5-live-taunt-acts.ts.
// Pure: no DOM; scripts/gen5-live.ts loads it through Vite's module runner, as src/script/ needs it.
import type { PokemonSet } from '@pkmn/sim'

import { LIVE_TEAMS, setOf } from '../src/gen5/backend/live-testing.ts'
import type { Player } from '../src/script/types.ts'
import { STEPS, TAUNT_SCENES, type TauntScene } from './gen5-live-taunt-acts.ts'
import { LIVE_ROOM, type Plan, TransformRun } from './gen5-live-transform-battle.ts'

export { LIVE_ROOM, TransformRun }

/** The scenes the run must show, under the name the shared plays read. */
export const SCENES = TAUNT_SCENES

/** The seed of the live run, which the dry mode's spec checks; no step depends on a roll. */
export const TAUNT_SEED = 4

const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const bulky = { ...NONE, hp: 252, def: 4 }
const held = (ability: string, item = 'Leftovers') => ({ item, ability, evs: bulky })

/** `front` with the specs' team behind it, six in all. */
const six = (player: Player, front: PokemonSet[]) => [
  ...front,
  ...LIVE_TEAMS[player]
    .filter((set) => !front.some(({ species }) => species === set.species))
    .slice(0, 6 - front.length),
]

/** The Blissey that leads and meets the Struggle menu, and the Mew with the Scarf. */
const NEAR = six('p1', [
  setOf('Blissey', ['Splash', 'Soft-Boiled'], held('Natural Cure')),
  setOf('Mew', ['Psychic', 'Splash', 'Soft-Boiled', 'Toxic'], held('Synchronize', 'Choice Scarf')),
])

/** The Sableye whose Prankster moves before the Splash it stops. */
const FAR = six('p2', [
  setOf('Sableye', ['Magic Room', 'Taunt', 'Splash', 'Soft-Boiled'], held('Prankster')),
])

export const TAUNT_PLAN: Plan<TauntScene> = { teams: { p1: NEAR, p2: FAR }, steps: STEPS }
