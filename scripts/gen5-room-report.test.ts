import { describe, expect, it } from 'vitest'

import { ROOM_CHECKS, RoomReport, wantedChecks } from './gen5-room-report'

function report() {
  const lines: string[] = []
  const made = new RoomReport((line) => lines.push(line))
  return { made, lines }
}

describe("the report of the run in Showdown's battle room (#247)", () => {
  it('passes when every wanted check passed', () => {
    const { made, lines } = report()
    made.check('menu', true, '140 s after the press')
    expect(made.end(['menu'])).toBe(0)
    expect(lines).toContain(`PASS menu: ${ROOM_CHECKS.menu} (140 s after the press)`)
    expect(lines.at(-1)).toBe('the run passed')
  })

  it('misses a wanted check the run never came to', () => {
    const { made, lines } = report()
    expect(made.end(['menu', 'end'])).toBe(1)
    expect(lines).toContain(`MISS end: ${ROOM_CHECKS.end} (the run did not come to it)`)
    expect(lines.at(-1)).toBe('the run failed: 2 missed')
  })

  // Scene: the frame's page loaded a second time at turn 2, and the count is right at turn 3.
  it('keeps a miss when a later look at the same check passes', () => {
    const { made } = report()
    made.check('loads', false, '2 loads')
    made.check('loads', true, '1 load')
    expect(made.end(['loads'])).toBe(1)
  })

  // Scene: no Terastallization is planned, the game picks one all the same, and the log lacks it.
  it('fails on a check that missed though the run did not want it', () => {
    const { made, lines } = report()
    made.check('menu', true, '140 s after the press')
    made.check('kept', false, 'the store is empty')
    expect(made.end(['menu'])).toBe(1)
    expect(lines).toContain(`MISS kept: ${ROOM_CHECKS.kept} (the store is empty)`)
  })

  it('fails on a miss of the shared steps, and not on a note or a check without a verdict', () => {
    const { made, lines } = report()
    made.open('sound', 'this machine has no sound device')
    made.note('after the Cancel the line reads ""')
    expect(made.end(['sound'])).toBe(0)
    expect(lines.filter((line) => line.startsWith('NOTE'))).toHaveLength(2)
    made.misses.push('t2: no choice after the taps')
    expect(made.end(['sound'])).toBe(1)
  })

  it('wants only what the turns can show', () => {
    expect(wantedChecks(5)).toEqual(Object.keys(ROOM_CHECKS))
    expect(wantedChecks(3)).not.toContain('ownStands')
    expect(wantedChecks(3)).toContain('keyMove')
    expect(wantedChecks(1)).toContain('second')
    expect(wantedChecks(1)).not.toContain('ownLine')
  })
})
