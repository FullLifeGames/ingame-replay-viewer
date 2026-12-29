// Stand-ins for the frames of a live run, for the specs of the verdicts that read them (#272): a PNG
// of the core's size, both screens one above the other, a flat scene with boxes of one colour over
// it, the last one on top.
import { crc32, deflateSync } from 'node:zlib'

export const WIDTH = 256
export const HEIGHT = 384
const SCENE = [90, 76, 68]
export const DARK = [24, 24, 24]
export const WHITE = [227, 227, 227]
export const SHADOW = [8, 8, 8]

export interface Box {
  readonly x: readonly [number, number]
  readonly y: readonly [number, number]
  readonly colour: readonly number[]
}

function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(body.length, 0)
  head.write(type, 4, 'latin1')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0)
  return Buffer.concat([head, body, crc])
}

export function frame(...boxes: Box[]): Buffer {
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
