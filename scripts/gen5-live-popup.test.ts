import { crc32, deflateSync } from 'node:zlib'

import { describe, expect, it } from 'vitest'

import { farPopup, popupFault } from './gen5-live-popup.ts'

// Scene: a foe's ability opens a dark bar on the right of the upper screen, with the Pokémon's name
// on its first line and the ability's on its second (#272). The frames are stand-ins of the game's
// size: a light scene, the bar where one is, and white blocks for the two lines.
const WIDTH = 256
const HEIGHT = 384
const SCENE = [90, 76, 68]
const DARK = [24, 24, 24]
const WHITE = [227, 227, 227]
const SHADOW = [8, 8, 8]

interface Box {
  readonly x: readonly [number, number]
  readonly y: readonly [number, number]
  readonly colour: readonly number[]
}

const bar = (from = 140): Box => ({ x: [from, WIDTH], y: [62, 75], colour: DARK })
const NAME: Box = { x: [162, 190], y: [58, 66], colour: WHITE }
const ABILITY: Box = { x: [182, 222], y: [70, 75], colour: WHITE }
/** The text casts a shadow over about a quarter of its line's row. */
const SHADOWS: Box = { x: [160, 230], y: [63, 65], colour: SHADOW }

function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(body.length, 0)
  head.write(type, 4, 'latin1')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0)
  return Buffer.concat([head, body, crc])
}

function frame(...boxes: Box[]): Buffer {
  const raw = Buffer.alloc(HEIGHT * (1 + WIDTH * 3))
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const over = boxes.findLast(
        (box) => x >= box.x[0] && x < box.x[1] && y >= box.y[0] && y < box.y[1],
      )
      raw.set(over?.colour ?? SCENE, y * (1 + WIDTH * 3) + 1 + x * 3)
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(WIDTH, 0)
  header.writeUInt32BE(HEIGHT, 4)
  header.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const NAMED = frame(bar(), SHADOWS, NAME, ABILITY)
const NAMELESS = frame(bar(), NAME)
const EMPTY = frame()

describe('farPopup', () => {
  it('tells a bar with the ability on its second line from one without', () => {
    expect(farPopup(NAMED)).toBe('named')
    expect(farPopup(NAMELESS)).toBe('nameless')
  })

  it.each([
    ['the scene alone', EMPTY],
    ['a bar still sliding in', frame(bar(215))],
    ['a screen faded to black', frame({ x: [0, WIDTH], y: [0, HEIGHT], colour: DARK })],
    ['dark rows too few for a bar', frame({ x: [140, WIDTH], y: [62, 68], colour: DARK })],
    ['a dark band of the scenery', frame({ x: [0, WIDTH], y: [36, 56], colour: [48, 48, 44] })],
    [
      'a dark band of the scenery at the right edge',
      frame({ x: [140, WIDTH], y: [36, 56], colour: [36, 32, 24] }),
    ],
  ])('sees no pop-up in %s', (_, shot) => {
    expect(farPopup(shot)).toBe('none')
  })
})

describe('popupFault', () => {
  it('passes a film whose pop-up holds its ability', () => {
    expect(popupFault([EMPTY, frame(bar(215)), NAMED, NAMED, EMPTY])).toBeUndefined()
  })

  it.each([
    ['no frame at all', [], /no frame shows the pop-up/],
    ['no pop-up on any frame', [EMPTY, EMPTY], /no frame shows the pop-up/],
    ['a pop-up with no ability', [EMPTY, NAMELESS], /1 of 1 frames .* no ability/],
    ['one without a name beside a named one', [NAMELESS, NAMELESS, EMPTY, NAMED], /2 of 3 frames/],
  ])('names the fault of %s', (_, film, fault) => {
    expect(popupFault(film)).toMatch(fault)
  })
})
