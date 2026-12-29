import { describe, expect, it } from 'vitest'

import { blockVerdict, type Pixels } from './live-room-blocks'

type Colour = readonly [number, number, number]

/** A picture of `native` game pixels, each drawn as `block` x `block` pixels from `at` on. */
function drawn(
  native: { width: number; height: number },
  block: number,
  at = { x: 0, y: 0 },
  colour = (x: number, y: number): Colour => [x * 20, y * 20, 0],
): Pixels {
  const width = at.x + native.width * block
  const height = at.y + native.height * block
  return {
    width,
    height,
    at: (x, y) =>
      x < at.x || y < at.y
        ? [255, 255, 255]
        : colour(Math.floor((x - at.x) / block), Math.floor((y - at.y) / block)),
  }
}

const NATIVE = { width: 8, height: 6 }
const whole = (left = 0, top = 0) => ({ left, top, width: 24, height: 18 })
const judge = (pixels: Pixels, region = whole()) =>
  blockVerdict(pixels, { region, native: NATIVE, block: 3 })

describe('the blocks of a sharp picture', () => {
  it('passes a picture whose every block holds one colour', () => {
    expect(judge(drawn(NATIVE, 3))).toMatchObject({ ok: true })
  })

  it('finds the blocks where the picture starts between two of them', () => {
    const shifted = drawn(NATIVE, 3, { x: 2, y: 1 })
    expect(judge(shifted, whole(1.6, 0.8))).toMatchObject({ ok: true })
  })

  it('fails on one block of two colours', () => {
    const picture = drawn(NATIVE, 3)
    const smeared: Pixels = {
      ...picture,
      at: (x, y) => (x === 4 && y === 4 ? [9, 9, 9] : picture.at(x, y)),
    }
    const { ok, saw } = judge(smeared)
    expect(ok).toBe(false)
    expect(saw).toContain('1 of 48 blocks')
  })

  // Scene: the canvas was drawn at 2.5 pixels of the screen for each of the game's.
  it('fails a picture drawn at another scale', () => {
    const other: Pixels = {
      width: 24,
      height: 18,
      at: (x, y) => [Math.floor(x / 2.5) * 20, Math.floor(y / 2.5) * 20, 0],
    }
    expect(judge(other).ok).toBe(false)
  })

  // Scene: a WebGL canvas read after the browser showed it is blank, and every block of it is one
  // colour.
  it('fails a picture of one colour', () => {
    const blank = drawn(NATIVE, 3, { x: 0, y: 0 }, () => [0, 0, 0])
    expect(judge(blank)).toEqual({ ok: false, saw: 'the picture holds 1 colour' })
  })

  it('fails a picture of another size than the game drawn so', () => {
    const { ok, saw } = judge(drawn(NATIVE, 3), { left: 0, top: 0, width: 16, height: 12 })
    expect(ok).toBe(false)
    expect(saw).toContain('16 x 12, not 24 x 18')
  })

  it('fails where the region reaches past the picture', () => {
    expect(judge(drawn(NATIVE, 3), whole(12, 0))).toMatchObject({ ok: false })
  })
})
