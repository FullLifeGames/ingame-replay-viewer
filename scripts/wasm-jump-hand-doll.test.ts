import { describe, expect, it } from 'vitest'

import { compareAt, turnsIn } from '../src/gen3/jump/testing.ts'
import { readState } from '../src/gen3/jump/state.ts'
import { decodeStream } from '../src/gen3/stream/decode.ts'
import { doll } from './wasm-jump-hand-doll.ts'
import { planBattle } from './wasm-jump-plan.ts'

const { stream, known } = doll()

/** The state at the start of `turn`. */
const at = (turn: number) =>
  readState(
    stream,
    stream.instructions.findIndex((one) => one.op === 'turn' && one.number === turn),
  )

const near = (turn: number) => at(turn).places
const slots = (turn: number) => at(turn).parties.near

describe('the hand-made battle of the dolls and disguises (#240)', () => {
  it('has a scene at each of 18 turns, and its bytes read back', () => {
    expect(turnsIn(stream)).toEqual(Array.from({ length: 18 }, (_, at) => at + 1))
    expect(known.size).toBe(0)
    expect(decodeStream(planBattle('hand-doll', [1]).whole)).toMatchObject({ hpNumbers: true })
  })

  it('opens at each turn with the state it has there', () => {
    for (const turn of turnsIn(stream)) {
      const { whole, jump, goesOn, shared } = compareAt(stream, turn)
      expect(jump, `turn ${String(turn)}`).toEqual(whole)
      expect(shared, `turn ${String(turn)}`).toEqual([])
      expect(goesOn).toBe(true)
    }
  })

  it('puts Reshiram behind the doll of Shed Tail, without the stages, until a hit breaks it', () => {
    for (const turn of [2, 3]) {
      expect(near(turn).near).toMatchObject({ slot: 3, doll: true, substitute: true, stages: {} })
    }
    expect(near(4).near).toMatchObject({ slot: 3, doll: false, substitute: false })
  })

  it('moves both dolls with their Pokémon at Ally Switch', () => {
    expect(near(5)).toMatchObject({
      near: { slot: 3, doll: true },
      nearRight: { slot: 4, doll: true },
    })
    expect(near(6)).toMatchObject({
      near: { slot: 4, doll: true },
      nearRight: { slot: 3, doll: true },
    })
  })

  it('keeps each of a shared slot with its own numbers, before and after Ally Switch', () => {
    const latios = { slot: 0, hp: 250, maxHp: 301, status: 'none' }
    const zoroark = { slot: 0, hp: 120, maxHp: 219, status: 'brn' }
    expect(near(8)).toMatchObject({ near: latios, nearRight: zoroark })
    expect(near(9)).toMatchObject({ near: zoroark, nearRight: latios })
    expect(slots(9)[0]).toMatchObject({ hp: 120, maxHp: 219, status: 'brn' })
  })

  it.each([
    { gimmick: 'dynamax', copied: 0, taken: 11, ended: 12, entered: 14 },
    { gimmick: 'tera', copied: 1, taken: 16, ended: 17, entered: 18 },
  ] as const)(
    'gives Zoroark the $gimmick of the disguise, and the copied one none as it enters',
    ({ gimmick, copied, taken, ended, entered }) => {
      expect(slots(taken)[copied]?.gimmick).toBe(gimmick)
      expect(slots(ended)[copied]?.gimmick).toBeUndefined()
      expect(slots(ended)[2]?.gimmick).toBe(gimmick)
      expect(near(entered).nearRight).toMatchObject({ slot: copied })
      expect(slots(entered)[copied]?.gimmick).toBeUndefined()
    },
  )
})
