// The derivation table's row for the writes of copied moves (#241, src/gen5/live-moves.ts): each
// member of a move slot and the count of moves, on the battle readers' fixture and on the generated
// file. The Pokémon's address and its moves are ours, the same on both sides.
import { gen5Move } from '../src/gen5/backend/names.ts'
import { BATTLE } from '../src/gen5/battle-mons.fixtures.ts'
import type { BattleNumbers } from '../src/gen5/bw2-numbers.ts'
import { moveWrites } from '../src/gen5/live-moves.ts'
import type { Derivation } from './gen5-derived-table.ts'

/** An invented address of a Pokémon in main RAM. */
const MON_AT = 0x02011000

/** The writes that give a Pokémon its first two moves. */
const copyOf = (battle: BattleNumbers) =>
  moveWrites(battle, MON_AT, {
    monId: 9,
    species: 'Ditto',
    count: 2,
    slots: [
      { slot: 0, move: gen5Move('Surf'), pp: 4, maxPp: 5 },
      { slot: 1, move: gen5Move('Recover'), pp: 5, maxPp: 5 },
    ],
  })

export const MOVES_ROW: Derivation = {
  name: 'moveWrites(BATTLE)',
  functions: ['src/gen5/live-moves.ts moveWrites'],
  ours: () => copyOf(BATTLE),
  real: ({ battle }) => copyOf(battle),
}
