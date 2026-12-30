import { runInNewContext } from 'node:vm'

import { describe, expect, it } from 'vitest'

import { outsideOf, overlapOf } from './live-room-crossing.ts'

/** A frame whose right edge stands at 739 and whose foot at 465. */
const FRAME = { left: 0, top: 0, width: 739, height: 465 }
const button = (left: number, top = 12) => ({ left, top, width: 68, height: 24 })

describe('how far a button of Showdown’s lies under our frame', () => {
  it('is nothing where they touch or stand apart', () => {
    expect(overlapOf(button(739), FRAME)).toBe(0)
    expect(overlapOf(button(800), FRAME)).toBe(0)
    expect(overlapOf(button(100, 465), FRAME)).toBe(0)
  })

  // Half a CSS pixel is under one pixel of the screen at every ratio up to 2.
  it('is nothing up to half a pixel, from either side', () => {
    expect(overlapOf(button(738.5), FRAME)).toBe(0)
    expect(overlapOf(button(100, 464.5), FRAME)).toBe(0)
    expect(overlapOf(FRAME, button(738.5))).toBe(0)
  })

  it('is told in px past that', () => {
    expect(overlapOf(button(738.25), FRAME)).toBe(0.75)
    expect(overlapOf(button(100, 463), FRAME)).toBe(2)
    expect(overlapOf(FRAME, button(737))).toBe(2)
  })

  it('takes an overlap in one direction alone for none', () => {
    expect(overlapOf(button(700, 600), FRAME)).toBe(0)
  })

  // The pages of the runs get it as its text, so it names nothing outside itself.
  it('works from its text alone', () => {
    const rebuilt = runInNewContext(`(${overlapOf.toString()})`) as typeof overlapOf
    expect(rebuilt(button(737), FRAME)).toBe(2)
  })
})

describe('how far Showdown’s scene stands out round our frame', () => {
  const scene = (height: number, width = 640) => ({ left: 0, top: 0, width, height })

  it('is nothing inside the frame, and up to half a pixel past it', () => {
    expect(outsideOf(scene(360), FRAME)).toBe(0)
    expect(outsideOf(scene(465.5, 739.5), FRAME)).toBe(0)
  })

  it('is the widest strip in px past that', () => {
    expect(outsideOf(scene(468), FRAME)).toBe(3)
    expect(outsideOf(scene(468, 751), FRAME)).toBe(12)
    expect(outsideOf({ ...scene(360), left: -2 }, FRAME)).toBe(2)
  })
})
