import { describe, expect, it } from 'vitest'

import type { WrittenSides } from '../src/gen5/backend/party-mon'
import type { Gen5Block } from '../src/gen5/backend/replay'
import type { MarkRecord } from '../src/gen5/hook'
import type { ServerCommand } from '../src/gen5/server-cmd'
import { arrivalChecks, jumpFigures } from './gen5-jump-check'
import type { PartyStart } from './gen5-moment-party'

// Invented numbers: clients, the slots' addresses, mon IDs, species, HP and frames.
const START: PartyStart = {
  near: { client: 3, slots: 0x02180010, mons: [{ monId: 20, species: 186 }] },
  far: { client: 5, slots: 0x02180100, mons: [{ monId: 40, species: 555 }] },
}
const WRITTEN = {
  player: [{ hp: 100, maxHp: 100 }],
  opponent: [{ hp: 100, maxHp: 100 }],
} as unknown as WrittenSides

const block = (name: string, line: number, ...commands: ServerCommand[]): Gen5Block => ({
  name,
  lines: [line],
  commands,
})
const hit = (monId: number, hp: number) => ({ command: 'SC_OP_SUBTRACT_HP', args: [monId, hp] })
const BLOCKS = [
  block('b1', 3, hit(20, 30)),
  block('b2', 5, hit(40, 10)),
  block('b3', 8, hit(20, 5)),
]
const ORDERS = [3, 5, 8].map((line) => ({ line, near: [20], far: [40] }))

const values = (near: number, far: number) =>
  [
    `near.slot0=0x14 near.slot0.hp=0x${near.toString(16)} near.slot0.maxHp=0x64`,
    `far.slot0=0x28 far.slot0.hp=0x${far.toString(16)} far.slot0.maxHp=0x64`,
  ].join(' ')

const mark = (
  name: string,
  near: number,
  far: number,
  at: { frame?: number; wallMs?: number } = {},
) => ({ name, values: values(near, far), frame: 0, wallMs: 0, ...at }) as MarkRecord

const check = (from: number, play: number, marks: MarkRecord[]) =>
  arrivalChecks(
    { blocks: BLOCKS, from, play },
    { marks, start: START, orders: ORDERS, written: WRITTEN },
  )

// Scene: at the turn's start both parties stand as the blocks before it leave them, and each block
// played after it leaves them as the whole replay would.
describe('arrivalChecks', () => {
  it('holds the arrival and each block played to the blocks before them', () => {
    const marks = [mark('at-turn', 70, 90), mark('b3-answered', 65, 90)]
    expect(check(2, 2, marks)).toMatchObject({ ok: true })
  })

  it('names a party that stands otherwise at the arrival', () => {
    const { ok, lines } = check(2, 1, [mark('at-turn', 70, 100), mark('b3-answered', 65, 90)])
    expect(ok).toBe(false)
    expect(lines.join('\n')).toContain(
      'arrival-answered: far slot 0: the game reads 100/100; the backend has 90/100',
    )
  })

  it('holds the arrival at turn 1 to the parties as written', () => {
    expect(check(0, 1, [mark('at-turn', 100, 100), mark('b1-answered', 70, 100)]).ok).toBe(true)
  })

  it('fails on a block with no mark', () => {
    expect(check(2, 1, [mark('at-turn', 70, 90)]).ok).toBe(false)
  })

  it('fails with no mark of the arrival', () => {
    expect(check(2, 1, [mark('b3-answered', 65, 90)]).ok).toBe(false)
  })
})

describe('jumpFigures', () => {
  it('counts the frames and seconds to the arrival and names the slowest block', () => {
    const marks = [
      mark('j1-answered', 0, 0, { frame: 140, wallMs: 900 }),
      mark('j2-answered', 0, 0, { frame: 145, wallMs: 1100 }),
      mark('handoff-answered', 0, 0, { frame: 160, wallMs: 2000 }),
      mark('at-turn', 0, 0, { frame: 160, wallMs: 2000 }),
    ]
    expect(jumpFigures(marks, 100)).toEqual({
      frames: 60,
      seconds: 2,
      slowest: { name: 'j1', frames: 40 },
    })
  })

  it('gives none without the arrival', () => {
    expect(jumpFigures([], 100)).toBeUndefined()
  })
})
