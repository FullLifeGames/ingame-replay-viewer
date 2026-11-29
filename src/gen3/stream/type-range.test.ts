// The type range on both sides of the stream (#128). The ROM's validator takes a type operand
// from TYPE_NORMAL to NUMBER_OF_MON_TYPES - 1 (sOperandRanges, replay_stream_check.c), and the
// backend writes the TYPE_* numbers of typeOf inside the range LAYOUT gives each type field. The
// spec reads the validator's C and resolves its names through the tables of the pinned tree.
import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import check from '../../../rom/gen3/src/replay_stream_check.c?raw'
import counts from '../tables/counts.json'
import { typeOf } from '../tables/lookup'
import types from '../tables/types.json'
import { OP } from './format'
import { LAYOUT } from './instructions'

interface Bounds {
  readonly bytes: number
  readonly min: number
  readonly max: number
}

/** The pinned tree's numbers by their C names: the TYPE_* rows and the counts. */
const NAMES: ReadonlyMap<string, number> = new Map([
  ...Object.entries(types).map(([name, [number]]) => [name, Number(number)] as const),
  ...Object.entries(counts),
])

const snake = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase()

/** A C term of the range table: a number, a name, or a name minus or plus a number. */
function resolve(term: string): number {
  const [, name = '', sign, amount = '0'] = /^(\w+)(?:\s*([+-])\s*(\d+))?$/.exec(term.trim()) ?? []
  const number = /^\d+$/.test(name) ? Number(name) : NAMES.get(name)
  if (number === undefined) throw new Error(`no number for ${name} in the tables`)
  return sign === '-' ? number - Number(amount) : number + Number(amount)
}

/** The range sOperandRanges gives an operand kind, such as OPERAND_TYPE. */
function cRange(kind: string): Bounds | undefined {
  const row = new RegExp(`^\\s*\\[${kind}\\]\\s*=\\s*\\{([^}]*)\\},$`, 'm').exec(check)
  const terms = row?.[1]?.split(',') ?? []
  if (terms.length !== 3) return undefined
  const [min, max, bytes] = terms.map(resolve) as [number, number, number]
  return { bytes, min, max }
}

/** The fields of LAYOUT whose operand sOpFormats gives as `kind`, as [op, field]. */
function cFields(kind: string): (readonly [string, string])[] {
  const ops = new Map(Object.keys(OP).map((op) => [snake(op), op] as const))
  const rows = check.matchAll(/^\s*\[REPLAY_OP_(\w+)\]\s*=\s*\{\s*\w+,\s*\{([^}]*)\}\s*\},$/gm)
  return [...rows].flatMap(([, name = '', operands = '']) => {
    const op = ops.get(name) ?? name
    return operands.split(',').flatMap((operand, at) => {
      if (operand.trim() !== kind) return []
      return [[op, layoutFields(op)[at]?.[0] ?? `operand ${String(at)}`] as const]
    })
  })
}

/** An op's fields in LAYOUT, none for an op LAYOUT does not hold. */
function layoutFields(op: string): readonly (readonly [string, unknown])[] {
  const layout: Readonly<Record<string, readonly (readonly [string, unknown])[]>> = LAYOUT
  return layout[op] ?? []
}

function layoutKind(op: string, field: string): unknown {
  return layoutFields(op).find(([name]) => name === field)?.[1]
}

describe('the type range in the backend and in the ROM validator (#128)', () => {
  const range = cRange('OPERAND_TYPE')
  const fields = cFields('OPERAND_TYPE')

  it('finds the type operand of TERA and MOVE_TYPE in the validator', () => {
    expect(fields).toEqual([
      ['tera', 'teraType'],
      ['moveType', 'type'],
    ])
  })

  it.each(fields)("gives %s's %s the validator's range", (op, field) => {
    expect(layoutKind(op, field)).toEqual(range)
  })

  it.each(
    Dex.forGen(9)
      .types.all()
      .map((type) => type.name),
  )("writes %s's number inside the validator's range", (name) => {
    expect(range).toBeDefined()
    expect(typeOf(name)).toBeGreaterThanOrEqual(range?.min ?? Infinity)
    expect(typeOf(name)).toBeLessThanOrEqual(range?.max ?? -Infinity)
  })
})
