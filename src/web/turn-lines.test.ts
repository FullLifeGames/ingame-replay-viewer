// The words of the turns (#217).
import { describe, expect, it } from 'vitest'

import { pickedLine, runningLine } from './status'
import {
  fromTurn,
  goingText,
  pastEndLine,
  PRESS_START,
  pickedPastEndLine,
  pickedTurnLine,
} from './turn-lines'

describe('the words of the turns', () => {
  it('names the turn a run goes to and the one it started at', () => {
    expect(goingText(31)).toBe('Going to turn 31')
    expect(runningLine({ label: 'A', turn: 31 }, { silence: undefined }).line).toBe(
      'Running A from turn 31.',
    )
    expect(runningLine({ label: 'A', turn: 0 }, { silence: undefined }).line).toBe('Running A.')
    expect(fromTurn(undefined)).toBe('')
  })

  it('says that a replay has no such turn', () => {
    expect(pastEndLine('A', 99, 54)).toBe('A ends in turn 54, so it has no turn 99.')
    expect(pastEndLine('A', 5, 0)).toBe('A ends before turn 1, so it has no turn 5.')
  })

  it("asks for Start after a link's turn", () => {
    expect(pickedTurnLine('A', 31)).toBe('Picked A, from turn 31. Press Start to play it.')
    expect(pickedPastEndLine('A', 99, 54)).toBe(
      'Picked A. It ends in turn 54, so it has no turn 99. Press Start to play it from the beginning.',
    )
    expect(pickedLine('A')).toContain(PRESS_START)
  })
})
