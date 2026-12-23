import { describe, expect, it } from 'vitest'

import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { moveOf } from '../src/gen3/tables/lookup.ts'

import { looksBytes, looksOf } from './wasm-looks-hand.ts'
import { LOOKS, LOOKS_SINGLE } from './wasm-looks-name.ts'

const opsOf = (name: string): readonly Instruction[] =>
  looksOf(name).stream.instructions.map((placed) => placed.instruction)
const linesOf = (ops: readonly Instruction[]) =>
  ops.flatMap((op) => (op.op === 'print' ? [op.text] : []))
const looksIn = (ops: readonly Instruction[]) =>
  ops.flatMap((op) => (op.op === 'formChange' && op.lasting ? [op.look] : []))
const moveAt = (ops: readonly Instruction[], name: string) =>
  ops.findIndex((op) => op.op === 'move' && op.move === moveOf(name).number)

describe('the hand-made battles looks and looks-single (#227, #228)', () => {
  it.each([LOOKS, LOOKS_SINGLE])(
    'translate %s with no line left out but the state lines',
    (name) => {
      const { script, stream } = looksOf(name)
      expect(stream.fallbacks).toEqual([])
      expect(new Set(script.dropped.map((line) => line.reason))).toEqual(
        new Set(['metadata', 'state']),
      )
      expect(looksBytes(name)).toEqual(stream.bytes)
    },
  )

  it('has no bytes for another name', () => {
    expect(looksBytes('hand')).toBeUndefined()
  })

  it('holds both Primal Reversions, Ultra Burst and the Tera formes', () => {
    const ops = opsOf(LOOKS)
    expect(looksIn(ops).filter((look) => look === 'primal')).toHaveLength(2)
    expect(looksIn(ops)).toContain('ultraBurst')
    expect(ops.filter((op) => op.op === 'tera')).toHaveLength(2)
  })

  it('holds a Gem and a weakening berry over the line, and Booster Energy spent last', () => {
    const ops = opsOf(LOOKS)
    const popUps = ops.flatMap((op) => (op.op === 'itemPopUp' ? [op.flush] : []))
    expect(popUps).toEqual([false, false, true])
    const heightened = ops.findIndex((op) => op.op === 'print' && op.text.includes('heightened'))
    expect(ops[heightened + 1]?.op).toBe('item')
  })

  it('holds Dream Eater on a Pokémon that is awake and both Cotton Spore lines', () => {
    const lines = linesOf(opsOf(LOOKS))
    const refused = lines.filter((line) => line.startsWith("It doesn't affect"))
    expect(refused).toHaveLength(3)
    expect(moveAt(opsOf(LOOKS), 'Cotton Spore')).toBe(-1)
    expect(moveAt(opsOf(LOOKS), 'Dream Eater')).toBe(-1)
  })

  it('names each of the two Wish users at the heal', () => {
    const wishes = linesOf(opsOf(LOOKS)).filter((line) => line.includes('wish came true'))
    expect(wishes).toEqual([
      "The opposing Umbreon's wish came true!",
      "The opposing Blissey's wish came true!",
    ])
  })

  it('brings each form back after it left', () => {
    const back = opsOf(LOOKS).flatMap((op) =>
      op.op === 'switchIn' ? [`${op.side} ${String(op.slot)}`] : [],
    )
    // Groudon, then Ogerpon, Necrozma, Kyogre and Terapagos again.
    expect(back).toEqual(
      expect.arrayContaining(['near 0', 'near 2', 'nearRight 1', 'far 0', 'farRight 1']),
    )
  })

  it('holds Power Construct, its way back and a hit the strong winds weaken', () => {
    const ops = opsOf(LOOKS_SINGLE)
    expect(looksIn(ops)).toEqual(['powerConstruct'])
    const weakened = ops.findIndex((op) => op.op === 'print' && op.text.includes('weakened'))
    expect(weakened).toBeGreaterThan(0)
    expect(weakened).toBeLessThan(moveAt(ops, 'Rock Slide'))
    expect(ops.filter((op) => op.op === 'switchIn' && op.side === 'near')).toHaveLength(2)
  })
})
