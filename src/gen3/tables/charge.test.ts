import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { chargeTurnOf } from './charge'

// The moves of Gen 1 to 3 that @pkmn marks as charging for a turn (`flags.charge`).
const CHARGING = Dex.moves.all().filter((move) => move.gen <= 3 && move.flags.charge === 1)

describe('the charge turns', () => {
  it('give each charging move of Gen 1 to 3 its line', () => {
    expect(CHARGING.length).toBeGreaterThan(5)
    const missing = CHARGING.filter((move) => chargeTurnOf(move.name) === undefined)
    expect(missing.map(({ name }) => name)).toEqual([])
  })

  it('play the line first, and the animation first for a move with a charge-turn effect', () => {
    expect(chargeTurnOf('Solar Beam')).toEqual({
      stringId: 'STRINGID_PKMNTOOKSUNLIGHT',
      animationFirst: false,
      semiInvulnerable: false,
      liftsTarget: false,
    })
    expect(chargeTurnOf('Skull Bash')?.animationFirst).toBe(true)
    expect(chargeTurnOf('Earthquake')).toBeUndefined()
  })

  // @pkmn gives the moves that hide their user a condition of their own (Showdown's
  // `onInvulnerability`), and no other charging move of Gen 1 to 3 has one.
  it('hide the user of exactly the charging moves that @pkmn gives a condition', () => {
    const hiding = CHARGING.filter((move) => chargeTurnOf(move.name)?.semiInvulnerable === true)
    const withCondition = CHARGING.filter((move) => move.condition !== undefined)
    expect(hiding.map(({ name }) => name)).toEqual(withCondition.map(({ name }) => name))
    expect(hiding).toHaveLength(4)
  })

  // Sky Drop came with Gen 5; its effect holds its target in the sky with its user (#146).
  it('lift the target of Sky Drop alone, which hides its user too', () => {
    expect(chargeTurnOf('Sky Drop')).toMatchObject({ semiInvulnerable: true, liftsTarget: true })
    const lifting = Dex.moves.all().filter((move) => chargeTurnOf(move.name)?.liftsTarget === true)
    expect(lifting.map(({ name }) => name)).toEqual(['Sky Drop'])
  })
})
