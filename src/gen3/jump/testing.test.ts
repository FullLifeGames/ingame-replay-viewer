// What `whatShows` leaves out of the comparison of a jump with the whole replay (#217), and that it
// leaves out nothing else: each field of a state, changed alone, shows or does not.
import { describe, expect, it } from 'vitest'

import type { Instruction } from '../stream/instructions'
import { doubleOf } from '../stream/testing'
import type { BattleState, PlaceState, SlotState } from './battle-state'
import { readState } from './state'
import { whatShows } from './testing'

/** A double's state with near slot 1 out, near slot 0 benched and the far left place empty. */
function state(): BattleState {
  const near: PlaceState = {
    ...{ slot: 1, hp: 80, maxHp: 100, status: 'par', species: 82, stages: { atk: 1 } },
    ...{ popUp: false, substitute: false, doll: false },
  }
  return {
    ...readState(doubleOf([]), 0),
    places: { near, far: { ...near, slot: 0, left: 'faint' } },
  }
}

const RETURNS: readonly Instruction[] = [
  { op: 'switchIn', side: 'near', slot: 0, hp: 100, status: 'none' },
]

/** Whether `change` of a state shows, with `rest` still to play. */
function shows(change: (state: BattleState) => void, rest: readonly Instruction[] = []): boolean {
  const changed = state()
  change(changed)
  const show = (one: BattleState) => JSON.stringify(whatShows(one, rest))
  return show(changed) !== show(state())
}

const place = (change: Partial<PlaceState>, at: 'near' | 'far' = 'near') =>
  shows(({ places }) => Object.assign(places[at] ?? {}, change))
const slot = (index: number, change: Partial<SlotState>, rest: readonly Instruction[] = []) =>
  shows(({ parties }) => Object.assign(parties.near[index] ?? {}, change), rest)

const COPY = { species: 5, side: 'far', slot: 0 } as const
const LASTING = { species: 5, look: 'change' } as const

describe('what shows of a position', () => {
  it.each<Partial<PlaceState>>([
    { slot: 0 },
    { left: 'faint' },
    { hp: 79 },
    { maxHp: 99 },
    { status: 'brn' },
    { species: 81 },
    { stages: { atk: 2 } },
    { stages: { atk: 1, spe: -1 } },
    { ability: 3 },
    { popUp: true },
    { substitute: true },
    { doll: true },
    { copy: COPY },
    { hidden: { user: 'near', target: 'far', move: 19 } },
  ])('is a change to %o', (change) => {
    expect(place(change)).toBe(true)
  })

  it('is not a stage of 0 or the look a form came with', () => {
    expect(place({ stages: { atk: 1, def: 0 } })).toBe(false)
    expect(place({ look: 'change' })).toBe(false)
  })

  it('is the species of a copy, and not the slot it came from', () => {
    const copies = (copy: NonNullable<PlaceState['copy']>) => (one: BattleState) =>
      whatShows({ ...one, places: { near: { ...(one.places.near as PlaceState), copy } } }, [])
    expect(copies({ ...COPY, slot: 2 })(state())).toEqual(copies(COPY)(state()))
    expect(copies({ ...COPY, species: 6 })(state())).not.toEqual(copies(COPY)(state()))
  })

  it('is the slot of an empty place and the way it was left, and nothing else of it', () => {
    expect(place({ slot: 1 }, 'far')).toBe(true)
    expect(place({ left: 'withdraw' }, 'far')).toBe(true)
    expect(place({ hp: 3, doll: true }, 'far')).toBe(false)
  })
})

describe('what shows of a party slot', () => {
  const marks: Partial<SlotState>[] = [
    { lasting: LASTING },
    { gimmick: 'mega' },
    { gimmick: 'tera' },
    { teraType: 4 },
  ]

  it('is its item, its maximum and its status, on the bench too', () => {
    expect(slot(0, { maxHp: 99 })).toBe(true)
    expect(slot(0, { item: 5 })).toBe(true)
    expect(slot(0, { status: 'slp' })).toBe(true)
  })

  it.each(marks)('is %o on the field, or on the bench of a Pokémon that returns', (mark) => {
    expect(slot(1, mark)).toBe(true)
    expect(slot(0, mark, RETURNS)).toBe(true)
    expect(slot(0, mark)).toBe(false)
  })

  it("is not a benched Pokémon's HP, which its entry brings", () => {
    expect(slot(0, { hp: 3 }, RETURNS)).toBe(false)
  })
})

describe('what shows of the field', () => {
  it('is all of it', () => {
    expect(shows((one) => (one.weather = 'sun'))).toBe(true)
    expect(shows((one) => (one.terrain = 'misty'))).toBe(true)
    expect(shows((one) => (one.text = 'Go!'))).toBe(true)
    expect(shows((one) => (one.lastMove = { user: 'near', move: 1 }))).toBe(true)
  })
})
