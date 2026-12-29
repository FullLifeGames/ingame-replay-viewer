// A foe's Pokémon joins a running battle (#269). A Random Battle has no Team Preview, so the foe's
// party starts with the Pokémon that have shown and placeholders behind them (live-random.ts), and
// before the block that sends a new one in, the page writes the real one over its placeholder. The
// game reads a Pokémon that comes in from the clients' battle Pokémon and from the sealed party
// Pokémon that it points to, so both take the member: the party's the bytes that the direct entry
// writes, the battle's every member that BattleMon_Create fills from them (pokebw2's
// src/battle/btl_pokeparam.c). The mon ID, the pointer and the state of a Pokémon that never came
// in stay as the placeholder has them. Pure: every number comes from build/gen5/bw2.json, and the
// base Attack, the types and the weight from @pkmn.
import type { Specie } from '@pkmn/data'

import { gen5Specie, gen5Type } from './backend/names.ts'
import { fieldOf } from './battle-mons.ts'
import type { Bw2Numbers, PkmNumbers } from './bw2-numbers.ts'
import { monWrite } from './mon-write.ts'
import { sealPkm } from './pkm-cipher.ts'
import { genderNumber, plainPkm, type WrittenPkm } from './pkm-fields.ts'
import { pkmFormat, type PkmMove } from './pkm-members.ts'
import type { MemoryWrite } from './ram-write.ts'

/** A foe that joins: its slot in the party at the battle's start, its species by @pkmn's name, a
 * forme's own, and the Pokémon as the party holds it. */
export interface FoeJoin {
  readonly slot: number
  readonly species: string
  readonly written: WrittenPkm
}

/** Where the placeholder stands: the battle's Pokémon and the party's that it points to. */
interface Placeholder {
  readonly address: number
  readonly src: number
}

/** What the battle's Pokémon takes its members from. */
interface Joining {
  readonly written: WrittenPkm
  readonly specie: Specie
  readonly pkm: PkmNumbers
}

/** The game's unit of weight is a tenth of a kilogram. */
const WEIGHTS_PER_KG = 10

/** The weight of a species as the battle's Pokémon holds it. */
export const weightOf = ({ weightkg }: Pick<Specie, 'weightkg'>): number =>
  Math.round(weightkg * WEIGHTS_PER_KG)

/** Each member of the battle's Pokémon that the battle's start fills from the party's. */
const MEMBERS: Readonly<Record<string, (joining: Joining) => number>> = {
  'core.exp': ({ written }) => written.exp,
  'core.species': ({ written }) => written.species,
  'core.maxHP': ({ written }) => written.maxHp,
  'core.hp': ({ written }) => written.hp,
  'core.heldItem': ({ written }) => written.item,
  'core.baseAbility': ({ written }) => written.ability,
  'core.level': ({ written }) => written.level,
  'core.baseAttack': ({ specie }) => specie.baseStats.atk,
  'core.baseForm': ({ written }) => written.form,
  attack: ({ written }) => written.stats.atk,
  defense: ({ written }) => written.stats.def,
  spAttack: ({ written }) => written.stats.spa,
  spDefense: ({ written }) => written.stats.spd,
  speed: ({ written }) => written.stats.spe,
  type1: ({ specie, pkm }) => gen5Type(pkm.types, specie.types[0]),
  type2: ({ specie, pkm }) => gen5Type(pkm.types, specie.types[1] ?? specie.types[0]),
  sex: ({ written, pkm }) => genderNumber(pkm, written.gender),
  ability: ({ written }) => written.ability,
  weight: ({ specie }) => weightOf(specie),
  moveCount: ({ written }) => written.moves.length,
  form: ({ written }) => written.form,
}

/** Each member of a move slot's two layers that the start fills. */
const MOVE_MEMBERS: Readonly<Record<string, (move: PkmMove) => number>> = {
  id: ({ move }) => move,
  pp: ({ pp }) => pp,
  maxPP: ({ pp }) => pp,
  ppUp: ({ ppUps }) => ppUps,
}
/** The true move and the one in use, which are the same until the Pokémon copies one. */
const LAYERS = ['truth', 'surface']

const NO_MOVE: PkmMove = { move: 0, pp: 0, ppUps: 0 }

/** The members of BattleMon that a join writes, which its layout must hold. */
export const JOIN_MEMBERS: readonly string[] = Object.keys(MEMBERS)
/** The members of BattleMoveWork that a join writes, which its layout must hold. */
export const JOIN_MOVE_MEMBERS: readonly string[] = LAYERS.flatMap((layer) =>
  Object.keys(MOVE_MEMBERS).map((member) => `${layer}.${member}`),
)

/** The writes that empty and fill every move slot of the battle's Pokémon at `address`. */
function slotWrites(
  { mon, moveWork }: Bw2Numbers['battle'],
  address: number,
  moves: readonly PkmMove[],
): MemoryWrite[] {
  const slots = fieldOf(mon, 'moves', 'BattleMon')
  return Array.from({ length: Math.floor(slots.size / moveWork.size) }, (_, slot) => {
    const at = address + slots.offset + slot * moveWork.size
    return LAYERS.flatMap((layer) =>
      Object.entries(MOVE_MEMBERS).map(([member, valueOf]) =>
        monWrite(moveWork, at, `${layer}.${member}`, valueOf(moves[slot] ?? NO_MOVE)),
      ),
    )
  }).flat()
}

/** The writes that put the foe's `join` in the place of `placeholder`, a Pokémon that never came
 * in. They must run before the command that sends the foe in. Throws by name on a member that the
 * layouts lack. */
export function joinWrites(
  numbers: Pick<Bw2Numbers, 'battle' | 'pkm' | 'entry'>,
  { address, src }: Placeholder,
  { species, written }: FoeJoin,
): MemoryWrite[] {
  const { battle, pkm } = numbers
  const joining = { written, specie: gen5Specie(species), pkm }
  const sealed = sealPkm(plainPkm(written, pkmFormat(numbers)).bytes, pkm)
  return [
    { kind: 'bytes', field: 'PartyPkm', address: src, bytes: [...sealed] },
    ...Object.entries(MEMBERS).map(([member, valueOf]) =>
      monWrite(battle.mon, address, member, valueOf(joining)),
    ),
    ...slotWrites(battle, address, written.moves),
  ]
}
