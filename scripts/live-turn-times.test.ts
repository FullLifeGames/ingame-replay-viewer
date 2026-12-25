import { describe, expect, it } from 'vitest'

import { TurnTimes } from './live-turn-times.ts'

// Scene: the runs write down how long a turn takes, from one turn's menu to the next (#251).
describe('the seconds a turn', () => {
  it('counts from the first menu of a turn to the first of the next, median and longest', () => {
    const times = new TurnTimes()
    expect(times.line()).toBeUndefined()
    for (const [turn, ms] of [
      [1, 1_000],
      [1, 9_000],
      [2, 21_000],
      [3, 51_000],
      [4, 61_000],
    ] as const)
      times.menu(turn, ms)
    expect(times.line()).toBe('seconds a turn, menu to menu: median 20.0, longest 30.0, over 3')
  })

  it('leaves out a turn that had no menu', () => {
    const times = new TurnTimes()
    times.menu(1, 0)
    times.menu(3, 40_000)
    times.menu(4, 45_000)
    times.menu(5, 56_000)
    expect(times.line()).toBe('seconds a turn, menu to menu: median 8.0, longest 11.0, over 2')
  })
})
