import { describe, expect, it } from 'vitest'

import { moveOf } from '../src/gen3/tables/lookup.ts'
import { challenged } from '../src/gen3/text/phrases-field.ts'
import { decodeStream } from './rom-shot-stream.ts'
import { twoTurnBytes, twoTurnStream } from './rom-shot-two-turn.ts'

const moves = () =>
  twoTurnStream().instructions.flatMap((instruction) =>
    instruction.op === 'move' ? [instruction] : [],
  )

describe('the two-turn stream (#189)', () => {
  it('encodes and decodes back to itself', () => {
    expect(decodeStream(twoTurnBytes())).toEqual(twoTurnStream())
  })

  it('opens with the intro line of the phrase module and ends with the win line and END', () => {
    const { instructions } = twoTurnStream()
    expect(instructions.slice(0, 2)).toEqual([
      { op: 'intro' },
      { op: 'print', text: challenged('Bob') },
    ])
    expect(instructions.slice(-2)).toEqual([
      { op: 'print', text: 'Bob won the battle!' },
      { op: 'end', outcome: 'farWon' },
    ])
  })

  it('plays the charge and then the hit of Phantom Force and of Shadow Force', () => {
    const phantomForce = moveOf('Phantom Force').number
    const shadowForce = moveOf('Shadow Force').number
    expect(moves()).toEqual([
      { op: 'move', user: 'near', target: 'near', move: phantomForce, animTurn: 0 },
      { op: 'move', user: 'near', target: 'far', move: phantomForce, animTurn: 1 },
      { op: 'move', user: 'far', target: 'far', move: shadowForce, animTurn: 0 },
      { op: 'move', user: 'far', target: 'near', move: shadowForce, animTurn: 1 },
    ])
  })

  it('shows each hit on its target: the hit, the HP change, and the faint that ends it', () => {
    const ops = twoTurnStream().instructions.map(({ op }) => op)
    expect(ops.filter((op) => op === 'hit')).toHaveLength(2)
    expect(ops.filter((op) => op === 'hp')).toHaveLength(2)
    expect(ops.filter((op) => op === 'sendOut')).toHaveLength(2)
    expect(ops).toContain('faint')
  })
})
