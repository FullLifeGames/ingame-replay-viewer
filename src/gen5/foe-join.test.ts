import { describe, expect, it } from 'vitest'

import { gen5Specie, gen5Type } from './backend/names'
import { type PartyMon, trainerOt, writtenMon } from './backend/party-mon'
import { REPLAY_NUMBERS as NUMBERS } from './backend/replay.fixtures'
import { BATTLE } from './battle-mons.fixtures'
import type { FieldLayout } from './bw2-numbers'
import { JOIN_MEMBERS, JOIN_MOVE_MEMBERS, joinWrites } from './foe-join'
import { openPkm, pkmConstant, pkmLayout } from './pkm-cipher'
import { type ReadPkm, readPkm } from './pkm-fields'
import { pkmFormat } from './pkm-members'
import { type MemoryWrite, wordWrites } from './ram-write'

// The numbers of the game are the fixtures' invented ones, and both addresses are made up.
const MON = 0x02011000
const SRC = 0x02012400
const { pkm, entry, forms } = NUMBERS
const JOIN_NUMBERS = { battle: BATTLE, pkm, entry }
const FORMAT = pkmFormat(NUMBERS)

const OWN = { ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, ppUps: [] }
const NO_EVS = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }

const mon = (species: string, rest: Partial<PartyMon> = {}): PartyMon => ({
  species,
  name: gen5Specie(species).baseSpecies,
  nicknamed: false,
  level: 82,
  shiny: false,
  nature: 'Hardy',
  moves: [],
  own: { ...OWN, evs: NO_EVS, exp: 11_395 },
  ...rest,
})

const joinOf = (one: PartyMon) => {
  const options = { ot: trainerOt('Blue'), salt: 3, format: FORMAT, forms, hp: 100 }
  return { slot: 3, species: one.species, written: writtenMon(one, options) }
}

/** Main RAM where every byte holds `fill`, after `writes`. */
function ramAfter(writes: readonly MemoryWrite[], fill: number) {
  const words = new Map<number, number>()
  const word = (address: number) => words.get(address) ?? (fill * 0x01010101) >>> 0
  for (const write of writes) {
    const made = wordWrites(write, word)
    if ('fault' in made) throw new Error(made.fault)
    for (const { address, value } of made.words) words.set(address, value)
  }
  const byte = (at: number) => (word(at - (at % 4)) >>> ((at % 4) * 8)) & 0xff
  const bytes = (at: number, size: number) =>
    Uint8Array.from({ length: size }, (_, i) => byte(at + i))
  const field = (base: number, one: FieldLayout | undefined) => {
    if (one === undefined) throw new Error('the fixture lacks the member')
    const whole = bytes(base + one.offset, one.size).reduceRight((sum, b) => sum * 256 + b, 0)
    return Math.floor(whole / 2 ** (one.bit ?? 0)) % 2 ** (one.bits ?? one.size * 8)
  }
  return { bytes, field }
}

/** What the battle's Pokémon and the party's hold after `one` joined over bytes of `fill`. */
function joined(one: PartyMon, fill = 0) {
  const ram = ramAfter(joinWrites(JOIN_NUMBERS, { address: MON, src: SRC }, joinOf(one)), fill)
  const opened = openPkm(ram.bytes(SRC, pkmLayout(pkm, 'PartyPkm').size), pkm)
  const inBattle = (member: string) => ram.field(MON, BATTLE.mon.fields[member])
  const first = MON + (BATTLE.mon.fields.moves?.offset ?? NaN)
  const inSlot = (slot: number, member: string) =>
    ram.field(first + slot * BATTLE.moveWork.size, BATTLE.moveWork.fields[member])
  return { party: readPkm(opened.plain, FORMAT), opened, inBattle, inSlot }
}

const ROTOM = mon('Rotom-Wash', {
  ability: 'Levitate',
  item: 'Leftovers',
  moves: ['Pain Split', 'Hydro Pump', 'Volt Switch', 'Will-O-Wisp'],
})
const PELIPPER = mon('Pelipper', { level: 72, gender: 'M', ability: 'Keen Eye', moves: ['Surf'] })
const JELLICENT = mon('Jellicent', { level: 83, gender: 'F', shiny: true })
const GOLEM = mon('Golem', { gender: 'M', item: 'Custap Berry' })
const UMBREON = mon('Umbreon', { gender: 'F', moves: ['Wish', 'Toxic'] })

const GENDERS = { male: 'GENDER_MALE', female: 'GENDER_FEMALE', none: 'GENDER_UNKNOWN' }

/** What the battle's start gives each member of the battle's Pokémon from the party's
 * (BattleMon_Create and setupBySrcData in pokebw2's src/battle/btl_pokeparam.c): most from the
 * party Pokémon itself, the base Attack, the types and the weight from its species and form. */
const CREATED: Readonly<Record<string, (party: ReadPkm, species: string) => number>> = {
  'core.exp': ({ exp }) => exp,
  'core.species': ({ species }) => species,
  'core.maxHP': ({ maxHp }) => maxHp,
  'core.hp': ({ hp }) => hp,
  'core.heldItem': ({ item }) => item,
  'core.baseAbility': ({ ability }) => ability,
  'core.level': ({ level }) => level,
  'core.baseAttack': (_, species) => gen5Specie(species).baseStats.atk,
  'core.baseForm': ({ form }) => form,
  attack: ({ stats }) => stats.atk,
  defense: ({ stats }) => stats.def,
  spAttack: ({ stats }) => stats.spa,
  spDefense: ({ stats }) => stats.spd,
  speed: ({ stats }) => stats.spe,
  type1: (_, species) => gen5Type(pkm.types, gen5Specie(species).types[0]),
  type2: (_, species) => {
    const [first, second = first] = gen5Specie(species).types
    return gen5Type(pkm.types, second)
  },
  sex: ({ gender }) => pkmConstant(pkm, GENDERS[gender]),
  ability: ({ ability }) => ability,
  weight: (_, species) => Math.round(gen5Specie(species).weightkg * 10),
  moveCount: ({ moves }) => moves.filter(({ move }) => move !== 0).length,
  form: ({ form }) => form,
}

describe('joinWrites', () => {
  // Scene: your Raikou's Roar drags out a Rotom-Wash that nobody has seen before.
  it('writes the sealed Pokémon where the battle’s Pokémon points, with its right checksum', () => {
    const { opened, party } = joined(ROTOM, 0xa5)
    expect(opened.checksumRight).toBe(true)
    expect(party).toMatchObject({
      species: gen5Specie('Rotom').num,
      form: forms['Rotom-Wash'],
      level: 82,
      gender: 'none',
      shiny: false,
      hp: 100,
      maxHp: 100,
    })
  })

  // Scene: a member that the layout gains must not stay the placeholder's without a word.
  it('writes every member by a rule that the battle’s start has too', () => {
    expect([...JOIN_MEMBERS].sort()).toEqual(Object.keys(CREATED).sort())
  })

  it.each([ROTOM, PELIPPER, JELLICENT, GOLEM, UMBREON])(
    'gives the battle’s $species what the battle’s start gives it',
    (one) => {
      const { party, inBattle } = joined(one, 0xff)
      const held = JOIN_MEMBERS.map((member) => [member, inBattle(member)])
      expect(held).toEqual(
        JOIN_MEMBERS.map((member) => [member, CREATED[member]?.(party, one.species)]),
      )
    },
  )

  it.each([ROTOM, PELIPPER])('gives $species its moves in both layers of each slot', (one) => {
    const { party, inSlot } = joined(one, 0xff)
    const slots = party.moves.map(({ move, pp, ppUps }, slot) => {
      const want = { id: move, pp, maxPP: pp, ppUp: ppUps }
      const layer = (name: string) =>
        Object.fromEntries(Object.keys(want).map((key) => [key, inSlot(slot, `${name}.${key}`)]))
      return [layer('truth'), layer('surface'), want]
    })
    expect(slots).toHaveLength(4)
    for (const [truth, surface, want] of slots) {
      expect(truth).toEqual(want)
      expect(surface).toEqual(want)
    }
    expect(JOIN_MOVE_MEMBERS).toHaveLength(8)
  })

  // Scene: the form shares its halfword with the bits that say how the Pokémon came in.
  it('keeps the bits beside the form it starts in', () => {
    expect(joined(ROTOM, 0xff).inBattle('core.illusion')).toBe(0x1ff)
    expect(joined(ROTOM, 0).inBattle('core.illusion')).toBe(0)
  })

  it('leaves the pointer and the mon ID, which the party keeps', () => {
    const { inBattle } = joined(ROTOM, 0x5a)
    expect(inBattle('core.src')).toBe(0x5a5a5a5a)
    expect(inBattle('core.monId')).toBe(0x5a)
  })

  // Scene: a numbers file from before the layout grew.
  it('stops by name on a layout without a member', () => {
    const fields = Object.fromEntries(
      Object.entries(BATTLE.mon.fields).filter(([name]) => name !== 'form'),
    )
    const battle = { ...BATTLE, mon: { ...BATTLE.mon, fields } }
    expect(() =>
      joinWrites({ ...JOIN_NUMBERS, battle }, { address: MON, src: SRC }, joinOf(ROTOM)),
    ).toThrow('the layout of BattleMon has no field form')
  })
})
