// The outro's trainer over another field (#198). A terrain still up at END keeps its background
// behind the trainer, so the field is not the intro's and a trainer's clear pixels differ between
// the two frames. The probe counts the pixels equal to the intro's trainer at each sideways offset:
// over another field only the trainer's own pixels can match, and they line up at one offset.
// These frames are drawn here: two fields, a trainer with clear pixels, a text box.
import { describe, expect, it } from 'vitest'

import type { Frame } from './rom-shot-probes.ts'
import { trainerCounts, trainerVerdict } from './rom-shot-trainer.ts'
import type { TrainerCheck } from './rom-shot-trainer.ts'

const WIDTH = 240
const HEIGHT = 160
const SIZE = 64

const introField = (x: number, y: number) => 0x204000 + ((x * 37 + y * 11) % 97)
const terrainField = (x: number, y: number) => 0x402060 + ((x * 29 + y * 17) % 89)
const trainerColour = (u: number, v: number) =>
  (u * 7 + v * 3) % 5 === 0 ? undefined : 0x800000 + ((u * 13 + v * 29) % 101) * 0x100

function frameOf(field: (x: number, y: number) => number, trainer?: { x: number; y: number }) {
  const frame: Frame = { width: WIDTH, height: HEIGHT, rgb: new Uint8Array(WIDTH * HEIGHT * 3) }
  const set = (x: number, y: number, colour: number) => {
    frame.rgb.set([(colour >> 16) & 0xff, (colour >> 8) & 0xff, colour & 0xff], (y * WIDTH + x) * 3)
  }
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) set(x, y, field(x, y))
  if (trainer === undefined) return frame
  for (let v = 0; v < SIZE; v++) {
    for (let u = 0; u < SIZE && trainer.x + u < WIDTH; u++) {
      const colour = trainerColour(u, v)
      if (colour !== undefined) set(trainer.x + u, trainer.y + v, colour)
    }
  }
  return frame
}

// Near the intro and the outro place the trainer alike; far the outro's stands 32 pixels right.
const NEAR: TrainerCheck = {
  probe: 'trainer',
  before: 'intro',
  after: 'outro',
  from: { x: 48, y: 48, width: SIZE, height: SIZE },
  to: { x: 48, y: 48, width: SIZE, height: SIZE },
  reach: 16,
}
const FAR: TrainerCheck = {
  ...NEAR,
  from: { x: 144, y: 8, width: SIZE, height: SIZE },
  to: { x: 176, y: 8, width: SIZE, height: SIZE },
}
const introNear = frameOf(introField, { x: 48, y: 48 })
const introFar = frameOf(introField, { x: 144, y: 8 })

describe('trainerCounts', () => {
  it('counts the pixels equal to the intro at each offset, the most at the trainer’s place', () => {
    const counts = trainerCounts(introNear, frameOf(terrainField, { x: 48, y: 48 }), NEAR)
    expect(counts).toHaveLength(33)
    expect(counts.indexOf(Math.max(...counts))).toBe(16)
  })

  it('refuses regions of two sizes and a window off the frame', () => {
    const wider = { ...NEAR, to: { ...NEAR.to, width: 65 } }
    expect(() => trainerCounts(introNear, introNear, wider)).toThrow(/two regions of one size/)
    expect(() => trainerCounts(introNear, introNear, { ...NEAR, reach: 60 })).toThrow(/reach of 60/)
  })
})

describe('trainerVerdict over another field', () => {
  it.each([
    ['near', NEAR, introNear, 48],
    ['far', FAR, introFar, 176],
  ])('passes the %s trainer in place', (_, check, intro, x) => {
    const y = check === NEAR ? 48 : 8
    const verdict = trainerVerdict(intro, frameOf(terrainField, { x, y }), check)
    expect(verdict.pass).toBe(true)
    expect(verdict.detail).toMatch(/^\d+ pixels match in place, \d+ at the next best offset$/)
  })

  it('fails a field with no trainer on it', () => {
    const verdict = trainerVerdict(introNear, frameOf(terrainField), NEAR)
    expect(verdict.pass).toBe(false)
    expect(verdict.detail).toMatch(/under the floor of 400/)
  })

  it('fails a black frame', () => {
    const black = { width: WIDTH, height: HEIGHT, rgb: new Uint8Array(WIDTH * HEIGHT * 3) }
    expect(trainerVerdict(introNear, black, NEAR).pass).toBe(false)
  })

  it.each([1, 2, 6])('fails a trainer %i pixels off its place', (off) => {
    const verdict = trainerVerdict(introNear, frameOf(terrainField, { x: 48 + off, y: 48 }), NEAR)
    expect(verdict.pass).toBe(false)
    expect(verdict.detail).toMatch(/best match stands/)
  })

  it('fails the far trainer where the intro drew it, 32 pixels short of its end', () => {
    const verdict = trainerVerdict(introFar, frameOf(terrainField, { x: 144, y: 8 }), FAR)
    expect(verdict.pass).toBe(false)
  })

  it('fails a best match that the offsets beside it come close to', () => {
    // Half the trainer in place and half a pixel off: neither offset stands out.
    const half = frameOf(terrainField, { x: 48, y: 48 })
    const other = frameOf(terrainField, { x: 49, y: 48 })
    half.rgb.set(other.rgb.subarray(0, (48 + 32) * WIDTH * 3), 0)
    const verdict = trainerVerdict(introNear, half, NEAR)
    expect(verdict.pass).toBe(false)
    expect(verdict.detail).toBe('1638 pixels match in place, 1612 at the next best offset')
  })
})
