// The rules of the turn row on both games' pages (#217, #223): what a pick puts into the field, what
// the field holds after a run took its turn, and the line for a turn past the end.
import { describe, expect, it } from 'vitest'

import { afterTake, linkTurn, onPick, pastEnd, stepRests, type TurnSummary } from './turn-row'
import { turnOfText } from './replay-input'

const summary = (over: Partial<TurnSummary> = {}): TurnSummary => ({
  label: 'A',
  lastTurn: 54,
  ...over,
})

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

  it('takes the words of the page that asks', () => {
    const words = {
      picked: (label: string, turn: number) => `${label} ${String(turn)}`,
      pastEnd: (label: string, turn: number, last: number) =>
        `${label} ${String(turn)} ${String(last)}`,
    }
    expect(onPick(summary({ turn: 3 }), words).line).toBe('A 3')
    expect(onPick(summary({ turn: 99 }), words).line).toBe('A 99 54')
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

describe('a turn that the replay lacks', () => {
  it('has a line past the last turn alone', () => {
    expect(pastEnd(summary(), 54)).toBeUndefined()
    expect(pastEnd(summary(), 99)).toBe('A ends in turn 54, so it has no turn 99.')
    expect(pastEnd(undefined, 99)).toBeUndefined()
  })

  it("has no link's turn past the end", () => {
    expect(linkTurn(summary({ turn: 54 }))).toBe(54)
    expect(linkTurn(summary({ turn: 55 }))).toBeUndefined()
    expect(linkTurn(summary())).toBeUndefined()
  })
})

describe('the steps at the ends of a replay', () => {
  it('rests Previous turn at turn 0 and Next turn at the last turn', () => {
    expect(stepRests(0, 54)).toEqual({ previous: true, next: false })
    expect(stepRests(1, 54)).toEqual({ previous: false, next: false })
    expect(stepRests(54, 54)).toEqual({ previous: false, next: true })
    // A battle that ends before its first turn.
    expect(stepRests(0, 0)).toEqual({ previous: true, next: true })
  })
})

describe('the turn that the field holds', () => {
  // Scene: the number field takes "1e1" and reads it as 10.
  it.each([
    ['12', 12],
    [' 012 ', 12],
    ['1e1', 10],
    ['0', 0],
    ['-3', 0],
  ])('reads %j as %i', (text, turn) => {
    expect(turnOfText(text)).toBe(turn)
  })

  it.each(['', ' ', '1.5', '12abc', 'x', 'Infinity'])('reads no turn in %j', (text) => {
    expect(turnOfText(text)).toBeUndefined()
  })
})
