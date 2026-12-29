import { describe, expect, it, vi } from 'vitest'

import { barFor, layBar } from './room-narrow'

/** A root element that keeps what `layBar` puts on it. */
function root() {
  const classes = new Set<string>()
  const properties = new Map<string, string>()
  const toggle = vi.fn((name: string, on: boolean) => {
    if (on) classes.add(name)
    else classes.delete(name)
    return on
  })
  const element = {
    classList: { toggle },
    style: { setProperty: (name: string, value: string) => properties.set(name, value) },
  }
  return { element, classes, height: () => properties.get('--room-bar') }
}

describe('the height of the bar above the picture (#270)', () => {
  it.each([
    [1600, 44],
    [560, 44],
    [559, 84],
    [352, 84],
    [351, 130],
    [200, 130],
  ])('in a page %i px wide is %i px', (width, height) => {
    expect(barFor(width)).toBe(height)
  })

  // A page out of sight has no size, and the bar keeps its one row until it has one.
  it('is one row’s without a width', () => {
    expect(barFor(0)).toBe(44)
  })

  it('puts the lines into a row of their own in a narrow page', () => {
    const { element, classes, height } = root()
    layBar(element, 356, 'above')
    expect([[...classes], height()]).toEqual([['bar-narrow'], '84px'])
    layBar(element, 640, 'above')
    expect([[...classes], height()]).toEqual([[], '44px'])
  })

  it('never takes that form where the bar stands beside the picture', () => {
    const { element, classes } = root()
    layBar(element, 356, 'above')
    layBar(element, 480, 'beside')
    expect([...classes]).toEqual(['bar-beside'])
  })
})
