// The battle of the module's run of Revival Blessing (scripts/wasm-live.ts revive, #231): the
// practice battle's sample teams, with a Pawmot in the near team. The near side picks as in the other
// runs, at random from what Showdown's request allows.
import { GEN9_TEAM_B, GEN9_TEAM_REVIVAL } from './live-teams-gen9.ts'
import { PRACTICE, type Setup } from './wasm-live-battle.ts'
import { DOUBLES, LAST_PLACES, VGC } from './wasm-live-double-setups.ts'
import { GIMMICK_SETUPS } from './wasm-live-gimmick-setups.ts'
import { HELD_SETUPS } from './wasm-live-held-setups.ts'
import { RANDOM_SETUPS } from './wasm-live-random.ts'

export const REVIVAL: Setup = {
  teams: { p1: GEN9_TEAM_REVIVAL, p2: GEN9_TEAM_B },
  revival: true,
}

const SETUPS: ReadonlyMap<string, Setup> = new Map([
  ['revive', REVIVAL],
  ['doubles-near', DOUBLES],
  ['doubles-far', DOUBLES],
  ['vgc', VGC],
  ['doubles-last', LAST_PLACES],
  ...HELD_SETUPS,
  ...GIMMICK_SETUPS,
  ...RANDOM_SETUPS,
])

/** The battle of the run `name`; `near`, `far` and a free seed play the practice battle. */
export const setupOf = (name: string): Setup => SETUPS.get(name) ?? PRACTICE
