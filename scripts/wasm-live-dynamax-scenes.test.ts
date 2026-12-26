// The scenes of a Dynamax as a module run of a Gen 8 Random Battle counts them in its stream (#259).
import { describe, expect, it } from 'vitest'

import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { dynamaxScenes } from './wasm-live-dynamax-scenes.ts'

const stream = (...instructions: object[]) => dynamaxScenes(instructions as Instruction[])

const op = (name: string, side = 'near', more: object = {}) => ({ op: name, side, ...more })
const start = (side = 'near') => [op('flushTextBox', side), op('dynamax', side)]
const menu = { op: 'choose', menu: 'turn' }
const form = op('formChange', 'near', { look: 'none', lasting: false })
const grown = (maxHp: number, side = 'near') => op('maxHp', side, { slot: 0, hp: maxHp, maxHp })
const end = [op('flushTextBox'), op('dynamaxEnd')]
const pause = { op: 'pause', wait: 'short', lead: 0 }

describe('the scenes of a Dynamax in the stream', () => {
  it('counts each side’s Dynamax apart', () => {
    expect(stream(...start(), ...start('far'))).toEqual({ dynamax: 1, foeDynamax: 1 })
  })

  it('counts a Gigantamax where the form came before the player’s Dynamax', () => {
    const [flush, dynamax] = start() as [object, object]
    expect(stream(flush, form, grown(500), dynamax)).toEqual({ dynamax: 1, gigantamax: 1 })
    expect(stream(form, flush, dynamax)).toEqual({ dynamax: 1 })
  })

  it('counts the turns’ menus of the second and the third turn, and no list', () => {
    const list = { op: 'choose', menu: 'switch' }
    expect(stream(menu, ...start(), list, menu, menu, menu)).toEqual({
      dynamax: 1,
      secondTurn: 1,
      thirdTurn: 1,
    })
    expect(stream(...start(), menu, ...end, menu)).toMatchObject({ secondTurn: 1 })
    expect(stream(...start(), menu, ...end, menu)).not.toHaveProperty('thirdTurn')
    expect(stream(...start('far'), menu)).not.toHaveProperty('secondTurn')
  })

  it('tells the end by the turns, by a switch and by a faint apart', () => {
    expect(stream(...end, menu)).toEqual({ endByTurn: 1 })
    const switched = [op('withdraw'), ...end, pause, op('switchIn'), op('faint')]
    expect(stream(...switched)).toEqual({ endBySwitch: 1 })
    const fainted = [...end, pause, op('faint', 'far'), op('faint'), op('switchIn')]
    expect(stream(...fainted)).toEqual({ endByFaint: 1 })
    expect(stream(op('dynamaxEnd', 'far'))).toEqual({})
  })

  it('counts a health box of four digits on the player’s side', () => {
    expect(stream(grown(1144), grown(999), grown(1144, 'far'))).toEqual({ bigHp: 1 })
  })
})
