import { describe, expect, it } from 'vitest'

import type { WrittenSides } from '../src/gen5/backend/party-mon'
import type { Gen5Block } from '../src/gen5/backend/replay'
import type { ServerCommand } from '../src/gen5/server-cmd'
import { hpLines, hpRefs } from './gen5-moment-hp'
import type { PartyStart } from './gen5-moment-party'
import { HP_AT, MAX_HP_AT, PARTY_NUMBERS } from './gen5-moment-party.fixtures'

// Invented numbers: the offsets (from the fixtures module), the slots' addresses, the clients,
// the mon IDs and the HP.
const START: PartyStart = {
  near: { client: 3, slots: 0x02180010, mons: [{ monId: 20, species: 186 }] },
  far: {
    client: 5,
    slots: 0x02180100,
    mons: [
      { monId: 40, species: 555 },
      { monId: 41, species: 242 },
    ],
  },
}

const ref = (name: string, address: number, at: number) => ({
  name,
  address,
  hops: [at],
  width: 2,
})

// Scene: the run of a whole replay reads each slot's HP and maximum at every answer (#221).
describe('hpRefs', () => {
  it('reads the HP and the maximum of the Pokémon that each slot points at', () => {
    expect(hpRefs({ parties: START }, PARTY_NUMBERS)).toEqual([
      ref('near.slot0.hp', 0x02180010, HP_AT),
      ref('near.slot0.maxHp', 0x02180010, MAX_HP_AT),
      ref('far.slot0.hp', 0x02180100, HP_AT),
      ref('far.slot0.maxHp', 0x02180100, MAX_HP_AT),
      ref('far.slot1.hp', 0x02180104, HP_AT),
      ref('far.slot1.maxHp', 0x02180104, MAX_HP_AT),
    ])
  })
})

/** The parties as the replay writes them: the near lead on real HP, the far two on 100. */
const WRITTEN = {
  player: [{ hp: 263, maxHp: 263 }],
  opponent: [
    { hp: 100, maxHp: 100 },
    { hp: 100, maxHp: 100 },
  ],
} as unknown as WrittenSides

const block = (name: string, ...commands: ServerCommand[]): Gen5Block => ({
  name,
  lines: [],
  commands,
})
const subtract = (monId: number, hp: number) => ({
  command: 'SC_OP_SUBTRACT_HP',
  args: [monId, hp],
})
const BLOCKS = [
  block('b1', subtract(20, 66)),
  block('b2', subtract(40, 52), { command: 'SC_MOVE_MSG', args: [20, 33] }),
  block(
    'b3',
    { command: 'SC_OP_ADD_HP', args: [20, 16] },
    { command: 'SC_OP_ZERO_HP', args: [41] },
  ),
]

/** A mark's values: each slot's mon ID, HP and maximum as `[monId, hp, maxHp]`. */
function mark(name: string, near: [number, number, number], ...far: [number, number, number][]) {
  const of = (side: string, slots: [number, number, number][]) =>
    slots.flatMap(([monId, hp, maxHp], slot) => [
      `${side}.slot${String(slot)}=0x${monId.toString(16)}`,
      `${side}.slot${String(slot)}.hp=0x${hp.toString(16)}`,
      `${side}.slot${String(slot)}.maxHp=0x${maxHp.toString(16)}`,
    ])
  return { name, values: [...of('near', [near]), ...of('far', far)].join(' ') }
}

const B1 = mark('b1-answered', [20, 197, 263], [40, 100, 100], [41, 100, 100])
const B2 = mark('b2-answered', [20, 197, 263], [40, 48, 100], [41, 100, 100])
// The far side has swapped: each slot is held to the Pokémon whose mon ID it reads.
const B3 = mark('b3-answered', [20, 213, 263], [41, 0, 100], [40, 48, 100])

describe('hpLines', () => {
  it('compares each slot at each answer with what the blocks’ commands leave', () => {
    expect(hpLines(BLOCKS, [B1, B2, B3], START, WRITTEN)).toEqual({
      lines: ['HP: 9 checks, 0 off'],
      off: 0,
    })
  })

  it('names a wrong HP and a wrong maximum with block, side and slot', () => {
    const marks = [
      B1,
      mark('b2-answered', [20, 196, 263], [40, 48, 100], [41, 100, 100]),
      mark('b3-answered', [20, 213, 263], [41, 0, 100], [40, 48, 99]),
    ]
    expect(hpLines(BLOCKS, marks, START, WRITTEN)).toEqual({
      lines: [
        'b2-answered: near slot 0: the game reads 196/263; the backend has 197/263',
        'b3-answered: far slot 1: the game reads 48/99; the backend has 48/100',
        'HP: 9 checks, 2 off',
      ],
      off: 2,
    })
  })

  it('counts a slot that led nowhere and a block with no mark', () => {
    const marks = [{ name: 'b1-answered', values: 'near.slot0=0x14 near.slot0.hp=0xc5' }]
    expect(hpLines(BLOCKS.slice(0, 2), marks, START, WRITTEN)).toEqual({
      lines: [
        'b1-answered: near slot 0: the game reads 197/none; the backend has 197/263',
        'b1-answered: far slot 0: the game reads none; the backend has none',
        'b1-answered: far slot 1: the game reads none; the backend has none',
        'b2-answered: no mark',
        'HP: 4 checks, 4 off',
      ],
      off: 4,
    })
  })
})
