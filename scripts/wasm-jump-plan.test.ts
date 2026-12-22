import { describe, expect, it } from 'vitest'

import { compareAt, turnsIn } from '../src/gen3/jump/testing.ts'
import { decodeStream } from '../src/gen3/stream/decode.ts'
import { double, single } from './wasm-jump-hand.ts'
import { planBattle } from './wasm-jump-plan.ts'
import { parseBattle } from './wasm-jump.ts'

describe('the hand-made battles', () => {
  it.each([
    ['hand', single],
    ['hand-double', double],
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
})

describe('the plan of a battle', () => {
  const plan = planBattle('hand-double', [3, 8])

  it('has the ops from TURN to the next one, or to END after the last turn', () => {
    const [third, last] = plan.jumps
    expect(third?.ops).toEqual(['turn', 'hp', 'withdraw', 'switchIn', 'print', 'turn'])
    expect(last?.ops.at(-1)).toBe('end')
  })

  it('names the place of its TURN in both streams', () => {
    for (const { turn, at, opening, bytes } of plan.jumps) {
      const start = { op: 'turn', number: turn }
      expect(decodeStream(plan.whole).instructions[at]).toEqual(start)
      expect(decodeStream(bytes).instructions[opening]).toEqual(start)
    }
  })

  it('watches the HP of a Pokémon on the field and not of a benched one', () => {
    const watched = planBattle('hand', [15]).jumps[0]?.watched ?? []
    const of = (side: string, slot: number) =>
      watched.filter((one) => one.side === side && one.slot === slot).map(({ value }) => value)
    expect(of('near', 0)).toEqual(['species', 'hp', 'maxHp', 'status'])
    expect(of('near', 2)).toEqual(['maxHp', 'status'])
    // Sceptile's Mega species, since it comes back.
    expect(of('far', 3)).toEqual(['species', 'maxHp', 'status'])
  })

  it('plays a replay on the floor its ID picks, whole and from a turn (#219)', () => {
    const replay = planBattle('994052', [5])
    const streams = [replay.whole, ...replay.jumps.map(({ bytes }) => bytes)]
    expect(streams.map((bytes) => decodeStream(bytes).background)).toEqual(['champion', 'champion'])
  })

  it('takes every turn of a battle where none is named, and refuses one it lacks', () => {
    expect(planBattle('hand', []).jumps.map(({ turn }) => turn)).toEqual(turnsIn(single().stream))
    expect(() => planBattle('994086', [40, 99])).toThrow('994086 has no turn 99')
  })
})

describe('the arguments of wasm:jump', () => {
  it('are a battle with or without its turns', () => {
    expect(parseBattle('994086:31,40')).toEqual({ name: '994086', turns: [31, 40] })
    expect(parseBattle('hand-double')).toEqual({ name: 'hand-double', turns: [] })
    expect(() => parseBattle('994086:')).toThrow('usage')
  })
})
