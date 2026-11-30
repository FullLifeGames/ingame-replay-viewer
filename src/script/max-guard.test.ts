import { describe, expect, it } from 'vitest'

import { isMaxGuard } from './max-guard'

describe('isMaxGuard (#135)', () => {
  it('takes the Max Move that is a stalling move', () => {
    expect(isMaxGuard('Max Guard')).toBe(true)
  })

  it('leaves a stalling move that is no Max Move, a Max Move that stalls nothing, and a name @pkmn lacks', () => {
    expect(['Protect', 'Max Quake', 'Mystery Guard'].filter(isMaxGuard)).toEqual([])
  })
})
