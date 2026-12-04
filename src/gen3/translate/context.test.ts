import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { doublesScriptOf, scriptOf } from '../../script/testing'
import { Gen3Error } from '../errors'
import { Context } from './context'

describe('Context', () => {
  it('splits a text too long for one PRINT at a word', () => {
    const ctx = new Context(scriptOf())
    ctx.print(3, `${'word '.repeat(60)}end`)
    const texts = ctx.instructions.map(({ instruction }) => instruction)
    expect(texts.map((instruction) => instruction.op)).toEqual(['print', 'print'])
    expect(ctx.instructions.every(({ line }) => line === 3)).toBe(true)
  })

  it('lists what a phrase reports with its line', () => {
    const ctx = new Context(scriptOf())
    ctx.print(9, { text: 'Hi!', fallback: { kind: 'phrase', detail: 'no game message for hi' } })
    expect(ctx.fallbacks).toEqual([{ line: 9, kind: 'phrase', detail: 'no game message for hi' }])
  })

  it('refuses a team member the log never showed and a side with no player', () => {
    const ctx = new Context(buildBattleScript('|gen|3\n|start\n'))
    expect(() => ctx.mon({ side: 'near', index: 0 })).toThrow(Gen3Error)
    expect(() => ctx.revealed({ side: 'far', index: 0 })).toThrow(/no team member 0 on the far/)
    expect(() => ctx.player('far')).toThrow(/no player on the far side/)
  })
  it('finds a Pokémon by its position, and one on the bench only beside its team slot', () => {
    const ctx = new Context(doublesScriptOf())
    const right = { side: 'far', index: 1, position: 'right' } as const
    ctx.enter(right, 0)

    expect(ctx.positionOf({ side: 'far', index: 1 })).toBe('farRight')
    expect(ctx.slotPositionOf(right)).toBe('farRight')
    expect(() => ctx.positionOf({ ...right, index: 0 })).toThrow(/0 is not active on the far side/)
    expect(ctx.slotPositionOf({ ...right, index: 0 })).toBe('far')
  })

  it('plays the field at the first Pokémon out, or at the near position with none', () => {
    const ctx = new Context(doublesScriptOf())
    expect(ctx.active.fieldPosition()).toBe('near')
    ctx.enter({ side: 'far', index: 1, position: 'right' }, 0)
    expect(ctx.active.fieldPosition()).toBe('farRight')
  })
})
