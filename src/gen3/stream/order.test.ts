import { describe, expect, it } from 'vitest'

import cTests from '../../../rom/gen3/test/replay_refuse_order.c?raw'
import { buildBattleScript } from '../../script/build'
import { REPLAYS } from '../../script/testing'
import { buildGen3Stream } from '../backend'
import { Gen3Error } from '../errors'
import { streamOfLog } from '../testing'
import { decodeStream } from './decode'
import { encodeStream } from './encode'
import { ANIM, type Op, OP, ORDER, POSITION } from './format'
import type { Instruction } from './instructions'
import { checkOrder, namesIn } from './order'
import { anim, END } from './order-builders'
import { ORDER_CASES } from './order-testing'
import { doubleOf, rawBytes, streamOf, streamWithLeads } from './testing'

describe('checkOrder, the encoder and the decoder', () => {
  for (const { name, instructions, double, refused } of ORDER_CASES) {
    it(name, () => {
      const stream = (double ? doubleOf : streamOf)([...instructions, END])
      if (refused === undefined) {
        expect(() => {
          checkOrder(stream)
        }).not.toThrow()
        expect(decodeStream(encodeStream(stream))).toEqual(stream)
        return
      }
      expect(() => {
        checkOrder(stream)
      }).toThrow(Gen3Error)
      expect(() => {
        checkOrder(stream)
      }).toThrow(refused)
      expect(() => encodeStream(stream)).toThrow(refused)
      expect(() => decodeStream(rawBytes(stream))).toThrow(refused)
    })
  }

  // One case per test replay: the loop over all of them ran past 5 s under a second heavy run
  // (#92).
  it.each(REPLAYS)("lets test replay $id's stream through", ({ log }) => {
    const { bytes } = buildGen3Stream(buildBattleScript(log))
    expect(() => {
      checkOrder(decodeStream(bytes))
    }).not.toThrow()
  })

  it('lets the backend write a double KO by Explosion in sand, its upkeep and both switch-ins', () => {
    const { instructions } = streamOfLog(
      '|-weather|Sandstorm',
      '|move|p1a: Dugtrio|Explosion|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|0 fnt',
      '|faint|p2a: Tyranitar',
      '|faint|p1a: Dugtrio',
      '|',
      '|-weather|Sandstorm|[upkeep]',
      '|upkeep',
      '|switch|p1a: Skarmory|Skarmory, F|100/100',
      '|switch|p2a: Gengar|Gengar, M|100/100',
      '|turn|2',
    )
    const ops = instructions.map(({ instruction }) => instruction)
    const upkeep = ops.findIndex((instruction) => instruction.op === 'anim')
    expect(ops[upkeep]).toEqual(anim('near', 'sandstormContinues'))
    expect(ops.slice(0, upkeep).filter(({ op }) => op === 'faint')).toHaveLength(2)
    expect(() => {
      checkOrder({ battleType: 'single', instructions: ops })
    }).not.toThrow()
  })
})

describe("a single's positions (#160)", () => {
  const right =
    /^the stream's instruction 4, SHOW_MON, names the near right position, which a single lacks$/
  it.each<[string, Instruction, RegExp]>([
    ['a battler', { op: 'showMon', side: 'nearRight' }, right],
    [
      'the target of a MOVE',
      { op: 'move', user: 'near', target: 'farRight', move: 1, animTurn: 0 },
      /^the stream's instruction 4, MOVE, names the far right position, which a single lacks$/,
    ],
    [
      'a party slot',
      { op: 'item', side: 'farRight', slot: 0, item: 1 },
      /^the stream's instruction 4, ITEM, names the far right position, which a single lacks$/,
    ],
  ])('refuse a right position as %s', (_, instruction, refused) => {
    const stream = streamWithLeads([instruction, END])
    expect(() => encodeStream(stream)).toThrow(refused)
    expect(() => decodeStream(rawBytes(stream))).toThrow(refused)
  })
})

describe('ORDER', () => {
  // Unsigned, as the C masks are: op 0x1f's bit would make the OR negative.
  const bits = (numbers: readonly number[]) => numbers.reduce((mask, n) => mask | (1 << n), 0) >>> 0

  it('names the ops whose side operands need a battler out', () => {
    const ops: readonly Op[] = [
      'withdraw',
      'move',
      'hit',
      'hp',
      'faint',
      'stat',
      'anim',
      'volatile',
      'ability',
      'itemPopUp',
      'trapTurn',
      'formChange',
      'showMon',
      'tera',
      'megaEvolve',
      'zPower',
      'dynamax',
      'dynamaxEnd',
      'illusionOff',
    ]
    expect(ORDER.onFieldOps).toBe(bits(ops.map((op) => OP[op])))
  })

  it("frees the six weather anims and the terrain's background fade (#146)", () => {
    const anims = [
      'rainContinues',
      'sunContinues',
      'sandstormContinues',
      'hailContinues',
      'snowContinues',
      'strongWinds',
      'restoreBg',
    ] as const
    expect(ORDER.freeAnims).toBe(bits(anims.map((name) => ANIM[name])))
  })

  // D6 of #146: an op from 0x20 on is free by rule, and both sides read a bit below 32 alone.
  it('keeps every op on the field and every anim below 32', () => {
    const onField = [...namesIn(OP, ORDER.onFieldOps)].map((op) => OP[op])
    expect(Math.max(...onField, ...Object.values(ANIM))).toBeLessThan(32)
  })

  it('reads no number past 31 as a bit of the mask', () => {
    const numbers = { withdraw: 5, past: 0x25 }
    expect(namesIn(numbers, 1 << 5)).toEqual(new Set(['withdraw']))
  })
})

// A TEST of replay_refuse_order.c: whether its stream is a double's, the ops it writes, each with
// its positions in order, and the error it expects.
interface CTest {
  readonly double: boolean
  readonly ops: readonly string[]
  readonly errors: readonly string[]
}

const positionsOf = (values: readonly unknown[]) =>
  values.filter((value) => typeof value === 'string' && Object.hasOwn(POSITION, value))

/** `REPLAY_SIDE_NEAR` and `REPLAY_POSITION_NEAR_RIGHT` as `near` and `nearRight`. */
const positionOfC = (arg: string) =>
  arg
    .replace(/^REPLAY_(?:SIDE|POSITION)_/, '')
    .toLowerCase()
    .replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())

function parseCTests(text: string): Map<string, CTest> {
  const tests = new Map<string, CTest>()
  for (const match of text.matchAll(/^TEST\("Replay: order: ([^"]+)"\)\n\{\n([\s\S]*?)^\}/gm)) {
    const [, name, body] = match as unknown as [string, string, string]
    const ops = [...body.matchAll(/ReplayStream_(\w+)\(([^)]*)\)/g)]
      .filter(([, call = '']) => !['Begin', 'Double', 'Mon', 'Data', 'Length'].includes(call))
      .map(([, call = '', args = '']) => {
        const positions = positionsOf(args.split(', ').map(positionOfC))
        // FormChangeAs writes a FORM_CHANGE as well, with a look.
        const op = call.charAt(0).toLowerCase() + call.slice(1).replace(/As$/, '')
        return [op, ...positions].join(' ')
      })
    const errors = [...body.matchAll(/REPLAY_ERROR_\w+/g)].map((error) => error[0])
    tests.set(name, { double: body.includes('ReplayStream_Double();'), ops, errors })
  }
  return tests
}

// The cases whose TEST is missing or writes another battle type, other ops, positions or verdicts.
function mismatches(text: string): string[] {
  const c = parseCTests(text)
  return ORDER_CASES.filter(({ name, instructions, double = false, refused }) => {
    const errors = [refused === undefined ? 'REPLAY_ERROR_NONE' : 'REPLAY_ERROR_ORDER']
    const ops = [...instructions, END].map((i) =>
      [i.op, ...positionsOf(Object.values(i))].join(' '),
    )
    return JSON.stringify(c.get(name)) !== JSON.stringify({ double, ops, errors })
  }).map(({ name }) => name)
}

describe('the order cases in TypeScript and in replay_refuse_order.c (I5)', () => {
  it('gives every case its TEST with the same battle type, ops, positions and verdict', () => {
    expect(mismatches(cTests)).toEqual([])
  })

  it('fails a TEST whose MOVE swaps its sides', () => {
    const swapped = cTests.replace(
      'Move(REPLAY_SIDE_NEAR, REPLAY_SIDE_FAR',
      'Move(REPLAY_SIDE_FAR, REPLAY_SIDE_NEAR',
    )
    expect(swapped).not.toBe(cTests)
    expect(mismatches(swapped)).toEqual(['a MOVE before any SEND_OUT is refused'])
  })

  it('gives every TEST its case', () => {
    const c = parseCTests(cTests)
    const names = new Set(ORDER_CASES.map(({ name }) => name))
    for (const name of c.keys()) expect(names.has(name), `${name} has no case`).toBe(true)
    expect(c.size).toBe(ORDER_CASES.length)
  })
})
