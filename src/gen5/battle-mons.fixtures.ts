// The invented numbers of the battle's readers (src/gen5/battle-mons.ts): pokebw2's names with
// layouts, offsets and clients of their own. scripts/gen5-fixtures-real.test.ts holds that no
// number here equals the generated one under the same name.
import type { BattleNumbers, SingleBattle } from './bw2-numbers.ts'

/** Invented layouts: the members the page follows, at offsets and in orders of their own, and a
 * single battle of three clients. */
export const BATTLE: BattleNumbers = {
  server: {
    size: 0x20,
    align: 4,
    upTo: 'pokeCon',
    fields: {
      seq: { offset: 0x08, size: 4 },
      proc: { offset: 0x0c, size: 4 },
      mainModule: { offset: 0x18, size: 4 },
      pokeCon: { offset: 0x1c, size: 4 },
    },
  },
  mainModule: {
    size: 0x14,
    align: 4,
    upTo: 'server',
    fields: { server: { offset: 0x10, size: 4 } },
  },
  pokeCon: {
    size: 0x158,
    align: 4,
    fields: {
      forServer: { offset: 0x00, size: 4 },
      parties: { offset: 0x0c, size: 0x80 },
      'parties.mons': { offset: 0x10, size: 0x18 },
      mainModule: { offset: 0x8c, size: 4 },
      mons: { offset: 0x90, size: 0xc8 },
    },
  },
  party: {
    size: 0x20,
    align: 4,
    fields: { count: { offset: 0x00, size: 1 }, mons: { offset: 0x04, size: 0x18 } },
  },
  monCore: {
    size: 0x1f,
    align: 4,
    upTo: 'monId',
    fields: {
      species: { offset: 0x02, size: 2 },
      hp: { offset: 0x04, size: 2 },
      maxHP: { offset: 0x06, size: 2 },
      heldItem: { offset: 0x0a, size: 2 },
      baseAbility: { offset: 0x0e, size: 2 },
      level: { offset: 0x1c, size: 1 },
      monId: { offset: 0x1e, size: 1 },
    },
  },
  // Four move slots of 0x16 bytes: the flag, then the move in use, then the true one. The core's
  // members stand where monCore has them, and the form it started in shares a halfword.
  mon: {
    size: 0x9a,
    align: 4,
    upTo: 'form',
    fields: {
      'core.species': { offset: 0x02, size: 2 },
      'core.hp': { offset: 0x04, size: 2 },
      'core.maxHP': { offset: 0x06, size: 2 },
      'core.heldItem': { offset: 0x0a, size: 2 },
      'core.baseAbility': { offset: 0x0e, size: 2 },
      'core.src': { offset: 0x10, size: 4 },
      'core.exp': { offset: 0x14, size: 4 },
      'core.baseAttack': { offset: 0x18, size: 2 },
      'core.level': { offset: 0x1c, size: 1 },
      'core.monId': { offset: 0x1e, size: 1 },
      'core.illusion': { offset: 0x20, size: 2, bit: 0, bits: 9 },
      'core.baseForm': { offset: 0x20, size: 2, bit: 9, bits: 6 },
      moves: { offset: 0x24, size: 0x58 },
      moveCount: { offset: 0x80, size: 2 },
      ability: { offset: 0x82, size: 2 },
      weight: { offset: 0x84, size: 2 },
      sex: { offset: 0x86, size: 2 },
      type2: { offset: 0x88, size: 2 },
      type1: { offset: 0x8a, size: 2 },
      speed: { offset: 0x8c, size: 4 },
      spDefense: { offset: 0x90, size: 2 },
      spAttack: { offset: 0x92, size: 2 },
      defense: { offset: 0x94, size: 2 },
      attack: { offset: 0x96, size: 2 },
      form: { offset: 0x98, size: 2 },
    },
  },
  moveWork: {
    size: 0x16,
    align: 2,
    fields: {
      linked: { offset: 0x00, size: 2 },
      'surface.id': { offset: 0x02, size: 4 },
      'surface.maxPP': { offset: 0x06, size: 2 },
      'surface.ppUp': { offset: 0x08, size: 2 },
      'surface.pp': { offset: 0x0a, size: 2 },
      'truth.id': { offset: 0x0c, size: 4 },
      'truth.maxPP': { offset: 0x10, size: 2 },
      'truth.pp': { offset: 0x12, size: 2 },
      'truth.ppUp': { offset: 0x14, size: 2 },
    },
  },
  waitSelectSeq: 7,
  single: { clientCount: 3, posClientIds: [2, 0, 1], clients: { player: 2, opponent: 0 } },
  double: { clientCount: 3, posClientIds: [2, 0, 1, 0, 2, 1], clients: { player: 2, opponent: 0 } },
  posNone: 9,
  constants: {},
  monIds: { firstByClient: [9, 21, 33], perClient: 7 },
}

/** An invented single battle of three clients, the first two swapped. */
export const SWAPPED_SINGLE: SingleBattle = {
  clientCount: 3,
  posClientIds: [1, 0, 2],
  clients: { player: 1, opponent: 0 },
}

/** The same with client 2 at two positions, so client 0 stands at none. */
export const ONE_CLIENT_TWICE: SingleBattle = { ...SWAPPED_SINGLE, posClientIds: [2, 2, 1] }
