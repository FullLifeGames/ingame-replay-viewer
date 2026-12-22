// Drawn double battles for the backend's specs (#225): two teams whose moves are drawn from a pool,
// played by @pkmn/sim with drawn choices, the log as a replay writes it, and what a spec keeps of
// the simulator as each turn begins.
import { type Battle, type PokemonSet, PRNG } from '@pkmn/sim'

import type { BattleScript } from '../../script/events.ts'
import { battleState } from './battle-state.ts'
import { setOf } from './live-testing.ts'
import { REPLAY_NUMBERS } from './replay.fixtures.ts'
import { simulatedLog } from './sim-testing.ts'

/** What a spec draws: each side's species, the moves, the rounds, and what else a set gets by its
 * place in the team. */
export interface Draw {
  readonly near: readonly string[]
  readonly far: readonly string[]
  readonly pool: readonly string[]
  readonly rounds: number
  readonly rest: (prng: PRNG, at: number) => Partial<PokemonSet>
}

const teamOf = (prng: PRNG, species: readonly string[], { pool, rest }: Draw) =>
  species.map((name, i) =>
    setOf(
      name,
      [0, 1, 2, 3].map(() => prng.sample(pool)),
      rest(prng, i),
    ),
  )

const TARGETS = ['', ' 1', ' 2']
const slotChoice = (prng: PRNG) => `move ${String(prng.random(1, 5))}${prng.sample(TARGETS)}`

/** The drawn double of `seed`: its log, and what `keep` reads of the simulator as each turn
 * begins, by the turn's number. */
export function drawnBattle<T>(seed: number, draw: Draw, keep: (battle: Battle) => T) {
  const first = String(seed) as `${number}`
  const prng = new PRNG(`${first},5,6,7`)
  const kept = new Map<number, T>()
  const round = () =>
    [0, 1].map(() => `${slotChoice(prng)}, ${slotChoice(prng)}`) as [string, string]
  const watch = (battle: Battle) => {
    // A drawn choice that the side cannot make, and a send-in, fall to the first one it can.
    while (!battle.ended && battle.requestState === 'switch') battle.makeChoices()
    for (const side of battle.sides) if (!side.isChoiceDone()) battle.choose(side.id, 'default')
    while (!battle.ended && battle.requestState === 'switch') battle.makeChoices()
    if (!battle.ended) kept.set(battle.turn, keep(battle))
  }
  const [near, far] = [teamOf(prng, draw.near, draw), teamOf(prng, draw.far, draw)]
  const rounds = Array.from({ length: draw.rounds }, round)
  const log = simulatedLog({ gen: 5, doubles: true, near, far, rounds, watch }, `${first},2,3,4`)
  return { log, kept }
}

/** A Pokémon of the simulator as `namesOf` writes it. */
export const nameOf = ({ side, name }: Battle['p1']['active'][number]) => `${side.id} ${name}`

/** The names of `script`'s Pokémon by mon ID, as `p1 Dragonite`. */
export function namesOf(script: BattleScript): ReadonlyMap<number, string> {
  const state = battleState(script, REPLAY_NUMBERS.battle)
  return new Map(
    (['near', 'far'] as const).flatMap((side) =>
      script.teams[side].map(
        ({ name }, index) =>
          [state.monIdOf({ side, index }), `${side === 'near' ? 'p1' : 'p2'} ${name}`] as const,
      ),
    ),
  )
}
