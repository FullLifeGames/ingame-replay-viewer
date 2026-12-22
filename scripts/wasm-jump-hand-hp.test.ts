import { describe, expect, it } from 'vitest'

import { compareAt, turnsIn } from '../src/gen3/jump/testing.ts'
import { openAt } from '../src/gen3/jump/index.ts'
import { decodeStream } from '../src/gen3/stream/decode.ts'
import { encodeStream } from '../src/gen3/stream/encode.ts'
import type { Stream } from '../src/gen3/stream/instructions.ts'
import { doubleHp, singleHp } from './wasm-jump-hand-hp.ts'
import { planBattle } from './wasm-jump-plan.ts'

/** The instructions of the catch-up that opens `turn`. */
const catchUp = (stream: Stream, turn: number) => {
  const { stream: jump, opening } = openAt(stream, turn)
  return jump.instructions.slice(0, opening)
}

const maxima = (stream: Stream, turn: number) =>
  catchUp(stream, turn).flatMap((one) =>
    one.op === 'maxHp' ? [[one.side, one.slot, one.maxHp, one.hp] as const] : [],
  )

describe('the hand-made battles with real HP (#218)', () => {
  it.each([
    ['hand-hp', singleHp, 'sidney'],
    ['hand-hp-double', doubleHp, 'gym'],
  ] as const)('print the numbers of %s on a floor of its own', (name, battle, floor) => {
    const { stream } = battle()
    expect(stream).toMatchObject({ hpNumbers: true, background: floor })
    const whole = decodeStream(planBattle(name, [1]).whole)
    expect(whole).toMatchObject({ hpNumbers: true, background: floor })
    expect(() => encodeStream(stream)).not.toThrow()
  })

  it.each([
    ['hand-hp', singleHp],
    ['hand-hp-double', doubleHp],
  ] as const)('open %s at each turn with the state it has there', (_name, battle) => {
    const { stream, known } = battle()
    const turns = turnsIn(stream)
    for (const turn of turns) {
      const { whole, jump, goesOn } = compareAt(stream, turn)
      expect(jump, `turn ${String(turn)}`).toEqual(whole)
      expect(goesOn).toBe(true)
    }
    expect([...known.keys()].filter((turn) => !turns.includes(turn))).toEqual([])
  })

  it('jumps into a running Dynamax and to a bench with a changed maximum', () => {
    const { stream } = singleHp()
    expect(maxima(stream, 2)).toContainEqual(['near', 0, 582, 400])
    expect(catchUp(stream, 2).map(({ op }) => op)).toContain('dynamax')
    // Zygarde-Complete is on the bench: its maximum comes before the entries.
    expect(maxima(stream, 5)).toEqual([['near', 1, 700, 500]])
  })

  it('jumps beside a disguise and to a lone position after a shared slot', () => {
    const { stream } = doubleHp()
    // Two positions, a maximum each, on the party slot of Latios.
    const beside = maxima(stream, 3).map(([side, slot, max]) => [side, slot, max])
    expect(beside).toContainEqual(['near', 1, 301])
    expect(beside).toContainEqual(['nearRight', 1, 219])
    // The disguise is over and the slot given back: nothing is left to state.
    expect(maxima(stream, 4)).toEqual([])
    // The disguise has left and the slot holds its numbers: the position's own, then the slot's.
    const ops = catchUp(stream, 5)
    const at = ops.findLastIndex((one) => one.op === 'maxHp' && one.side === 'near')
    expect(ops.slice(at, at + 3)).toMatchObject([
      { op: 'maxHp', side: 'near', slot: 1, maxHp: 301 },
      { op: 'hp', side: 'near' },
      { op: 'maxHp', side: 'nearRight', slot: 1, maxHp: 219 },
    ])
  })
})
