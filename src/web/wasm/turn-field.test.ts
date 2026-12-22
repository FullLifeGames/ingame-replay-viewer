// The rules of the turn field and its steps (#217): what a pick puts into the field, when the
// steps rest, and what the panel reads of a run that goes to a turn.
import { describe, expect, it } from 'vitest'

import { panelText } from '../status'
import type { ReplaySummary } from '../replay-choice'
import { TickClock } from './clock'
import { CONTROL } from './protocol'
import { afterTake, onPick, panelRun, stepsRest } from './turn-field'

const summary = (over: Partial<ReplaySummary> = {}): ReplaySummary =>
  ({
    label: 'A',
    lastTurn: 54,
    players: { near: 'N', far: 'F' },
    ...over,
  }) as ReplaySummary

/** A run that goes to `turn`; `words` are what its worker reported. */
const run = (turn: number, words: Partial<Record<keyof typeof CONTROL, number>> = {}) => {
  const control = new Int32Array(Object.keys(CONTROL).length)
  for (const [name, value] of Object.entries(words)) {
    control[CONTROL[name as keyof typeof CONTROL]] = value
  }
  const shown = summary()
  return {
    control,
    clock: new TickClock('1x', 0),
    summary: shown,
    turn,
    opening: turn > 0 ? 10 : 0,
    failure: undefined as string | undefined,
  }
}

describe('what a pick puts into the turn field', () => {
  it("fills it with a link's turn, and empties it without one", () => {
    expect(onPick(summary({ turn: 31 }))).toEqual({
      field: '31',
      line: 'Picked A, from turn 31. Press Start to play it.',
    })
    expect(onPick(summary())).toEqual({ field: '', line: undefined })
  })

  it('leaves it empty for a turn past the end, and says so', () => {
    const picked = onPick(summary({ turn: 99 }))
    expect(picked.field).toBe('')
    expect(picked.line).toContain('it has no turn 99')
  })

  it('empties after a run took its turn, unless the user typed since', () => {
    expect(afterTake('31', '31', 31)).toBe('')
    expect(afterTake('12', '31', 31)).toBe('12')
  })

  // A Start on an empty field took the turn of a link, which the field then got.
  it("empties a link's turn that an early Start took", () => {
    expect(afterTake('31', '', 31)).toBe('')
    expect(afterTake('12', '', 31)).toBe('12')
    expect(afterTake('12', '', 0)).toBe('12')
  })
})

describe('when Previous turn and Next turn rest', () => {
  const on = run(0)

  it('rests without a run, for another replay and while a pick is on its way', () => {
    expect(stepsRest(undefined, on.summary, false)).toBe(true)
    expect(stepsRest(on, summary(), false)).toBe(true)
    expect(stepsRest(on, on.summary, true)).toBe(true)
    expect(stepsRest({ ...on, summary: undefined }, undefined, false)).toBe(true)
  })

  it('works for the run on screen, one that has ended too', () => {
    expect(stepsRest(on, on.summary, false)).toBe(false)
    expect(stepsRest(run(0, { finished: 1 }), on.summary, false)).toBe(true)
    const ended = run(0, { finished: 1 })
    expect(stepsRest(ended, ended.summary, false)).toBe(false)
  })
})

describe("the panel's turn of a run that goes to turn 31", () => {
  const turnLine = (on: ReturnType<typeof run>) => panelText(on.summary, panelRun(on)).turn

  it('reads "Going to turn 31" until the game is there', () => {
    expect(turnLine(run(31, { opening: 10, done: 4 }))).toBe('Going to turn 31')
    expect(turnLine(run(31, { done: 10 }))).toBe('Turn 31')
    expect(turnLine(run(31, { done: 50, turn: 33 }))).toBe('Turn 33')
  })

  it('names no turn it did not reach after a failure', () => {
    const failed = run(31, { opening: 10, done: 4 })
    failed.failure = 'the game stopped'
    expect(turnLine(failed)).toBe('')
  })

  it('names no turn it did not reach after an error or the frame limit', () => {
    expect(turnLine(run(31, { done: 4, error: 2 }))).toBe('')
    expect(turnLine(run(31, { done: 4 }))).toBe('')
    expect(turnLine(run(31, { done: 4, finished: 1 }))).toBe('')
  })
})
