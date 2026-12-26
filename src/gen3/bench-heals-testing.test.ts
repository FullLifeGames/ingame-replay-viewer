import { describe, expect, it } from 'vitest'

import { benchHealed } from './bench-heals-testing'

const at = (hp: number, status = 'none', maxHp = 300) => ({ hp, maxHp, status })

describe('what Showdown heals on the bench with no line (#261)', () => {
  it('is a Regenerator’s third of its maximum HP at most, below Showdown’s HP alone', () => {
    const healed = (game: number, showdown: number) =>
      benchHealed('regenerator', at(game), at(showdown), false)
    expect([healed(150, 250), healed(200, 250), healed(1, 101)]).toEqual([true, true, true])
    // A benched Slowbro at too little HP by another cause, more HP in the game, and no difference.
    expect([healed(10, 250), healed(149, 250), healed(260, 250), healed(250, 250)]).toEqual([
      false,
      false,
      false,
      false,
    ])
  })

  it('rounds a Regenerator’s third up on the foe’s scale of 100', () => {
    const healed = (game: number) =>
      benchHealed('regenerator', at(game, 'none', 100), at(84, 'none', 100), true)
    expect([healed(50), healed(49)]).toEqual([true, false])
  })

  it('leaves a Regenerator’s status and maximum HP as they are', () => {
    expect(benchHealed('regenerator', at(200, 'brn'), at(250), false)).toBe(false)
    expect(benchHealed('regenerator', at(200), at(250, 'brn'), false)).toBe(false)
    expect(benchHealed('regenerator', at(200, 'brn'), at(250, 'brn'), false)).toBe(true)
    expect(benchHealed('regenerator', at(200, 'none', 280), at(250), false)).toBe(false)
  })

  it('is Natural Cure’s status alone: one in the game, none in Showdown, at the same HP', () => {
    expect(benchHealed('naturalcure', at(200, 'par'), at(200), false)).toBe(true)
    expect(benchHealed('naturalcure', at(200), at(200, 'par'), false)).toBe(false)
    expect(benchHealed('naturalcure', at(200, 'par'), at(200, 'brn'), false)).toBe(false)
    expect(benchHealed('naturalcure', at(190, 'par'), at(200), false)).toBe(false)
    expect(benchHealed('naturalcure', at(200), at(200), false)).toBe(false)
  })

  it('is nothing for another ability', () => {
    expect(benchHealed('sapsipper', at(200), at(250), false)).toBe(false)
  })
})
