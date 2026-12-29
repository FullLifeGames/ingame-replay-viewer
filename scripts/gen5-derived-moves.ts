// The derivation table's rows for the writes into the battle's Pokémon, on the battle readers'
// fixture and on the generated file: those of copied moves (#241, src/gen5/live-moves.ts), each
// member of a move slot and the count of moves, and those of a foe that joins (#269,
// src/gen5/foe-join.ts), each member that the battle's start fills. The addresses and the Pokémon
// are ours, the same on both sides.
import { gen5Move } from '../src/gen5/backend/names.ts'
import { trainerOt, writtenMon } from '../src/gen5/backend/party-mon.ts'
import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures.ts'
import { BATTLE } from '../src/gen5/battle-mons.fixtures.ts'
import type { BattleNumbers, Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { joinWrites } from '../src/gen5/foe-join.ts'
import { moveWrites } from '../src/gen5/live-moves.ts'
import { pkmFormat } from '../src/gen5/pkm-members.ts'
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

const MOVES_ROW: Derivation = {
  name: 'moveWrites(BATTLE)',
  functions: ['src/gen5/live-moves.ts moveWrites'],
  ours: () => copyOf(BATTLE),
  real: ({ battle }) => copyOf(battle),
}

/** An invented address of a party Pokémon in main RAM. */
const SRC_AT = 0x02012400

/** The writes that put a Rotom-Wash in the place of a placeholder. */
function joinOf(numbers: Pick<Bw2Numbers, 'battle' | 'pkm' | 'entry' | 'forms'>) {
  const species = 'Rotom-Wash'
  const mon = { species, name: 'Rotom', nicknamed: false, level: 82, shiny: false }
  const written = writtenMon(
    { ...mon, nature: 'Hardy', ability: 'Levitate', moves: ['Hydro Pump'] },
    { ot: trainerOt('Blue'), salt: 3, format: pkmFormat(numbers), forms: numbers.forms, hp: 100 },
  )
  return joinWrites(numbers, { address: MON_AT, src: SRC_AT }, { slot: 3, species, written })
}

const JOIN_ROW: Derivation = {
  name: 'joinWrites(BATTLE)',
  functions: ['src/gen5/foe-join.ts joinWrites', 'src/gen5/mon-write.ts monWrite'],
  ours: () => joinOf({ ...REPLAY_NUMBERS, battle: BATTLE }),
  real: joinOf,
}

/** The rows of the writes into the battle's Pokémon. */
export const MON_ROWS: readonly Derivation[] = [MOVES_ROW, JOIN_ROW]
