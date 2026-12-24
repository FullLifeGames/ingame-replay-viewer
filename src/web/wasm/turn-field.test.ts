// The viewer's rules of the turn steps (#217): when they rest, and what the panel reads of a run
// that goes to a turn. The field's own rules have their spec beside ../turn-row.ts.
import { describe, expect, it } from 'vitest'

import { panelText } from '../status'
import type { ReplaySummary } from '../replay-choice'
import { TickClock } from './clock'
import { CONTROL } from './protocol'
import { panelRun, stepsAt, stepsRest } from './turn-field'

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

describe('where the steps of a run stand', () => {
  it('names the turn it goes to or is in, and the last one', () => {
    expect(stepsAt(run(31))).toEqual({ turn: 31, last: 54 })
    expect(stepsAt(run(0, { turn: 54 }))).toEqual({ turn: 54, last: 54 })
    expect(stepsAt(undefined)).toBeUndefined()
    expect(stepsAt({ ...run(1), summary: undefined })).toBeUndefined()
  })

  it('counts a press that waits, the beginning too', () => {
    expect(stepsAt(run(31), 54)).toEqual({ turn: 54, last: 54 })
    expect(stepsAt(run(31), 0)).toEqual({ turn: 0, last: 54 })
  })
})
