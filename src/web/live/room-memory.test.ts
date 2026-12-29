// What the browser keeps of the player's choices in Showdown's battle room (#257, #268).
import { describe, expect, it } from 'vitest'

import { viewMemory } from './room-memory'

function store(first?: string) {
  let kept = first ?? null
  return {
    getItem: () => kept,
    setItem: (_key: string, value: string) => {
      kept = value
    },
  }
}

describe('the kept choice of the views and the size', () => {
  it('keeps view, stand and size over each other’s writes', () => {
    const kept = store()
    const memory = viewMemory(() => kept)
    memory.write({ size: 'smaller' })
    memory.write({ view: 'both' })
    memory.write({ stand: 'stacked' })
    expect(memory.read()).toEqual({ view: 'both', stand: 'stacked', size: 'smaller' })
    viewMemory(() => kept).write({ size: 'larger' })
    expect(memory.read()).toEqual({ view: 'both', stand: 'stacked', size: 'larger' })
  })

  it.each(['{"size":"huge"}', '{"size":2}', '{"size":null}', '{', '7'])(
    'takes %s for no choice of the size',
    (value) => {
      expect(viewMemory(() => store(value)).read().size).toBeUndefined()
    },
  )
})
