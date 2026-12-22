import { describe, expect, it } from 'vitest'

import type { ScriptEvent } from '../script/events'
import { otherPlayer, playersOf, ratingsOf, sideLine } from './sides'

const player = (side: 'near' | 'far', name: string, rating?: number) =>
  ({
    kind: 'player',
    line: 0,
    side,
    name,
    ...(rating === undefined ? {} : { rating }),
  }) as unknown as ScriptEvent

// Scene: both pages head each side with the side's word, the player and the rating (#216, #220).
describe('sideLine', () => {
  it('reads the side, the name and the rating', () => {
    expect(sideLine('near', 'Alice', 1289)).toBe('Near side: Alice (1289)')
    expect(sideLine('far', 'Alice')).toBe('Far side: Alice')
  })
})

describe('playersOf and ratingsOf', () => {
  const events = [
    player('near', 'Alice', 1289),
    player('far', 'Bob'),
    player('near', 'Alicia'),
    player('far', 'Bob', 1100),
  ]

  it('take the first name and the first rating of each side', () => {
    expect(playersOf(events)).toEqual({ near: 'Alice', far: 'Bob' })
    expect(ratingsOf(events)).toEqual({ near: 1289, far: 1100 })
  })

  it('give no ratings for a log without any', () => {
    expect(ratingsOf([player('near', 'Alice'), player('far', 'Bob')])).toBeUndefined()
  })
})

it('otherPlayer names the other player', () => {
  expect([otherPlayer('p1'), otherPlayer('p2')]).toEqual(['p2', 'p1'])
})
