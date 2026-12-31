// Reads a screenshot PNG in Node: the count of its colours, so the page's e2e reads a game frame in
// memory and never writes it anywhere (the frame is ROM-derived), and the share of a frame's lower
// half that differs between two frames, for the live run of the targets (#230). It reads what
// Chromium and the core write: 8-bit RGB or RGBA, not interlaced.
import { inflateSync } from 'node:zlib'

const SIGNATURE_BYTES = 8
const BYTES_PER_PIXEL: Readonly<Partial<Record<number, number>>> = { 2: 3, 6: 4 }

interface Image {
  readonly width: number
  readonly height: number
  readonly bpp: number
  readonly data: Buffer
}

function readImage(png: Buffer): Image {
  let at = SIGNATURE_BYTES
  let header: Buffer | undefined
  const parts: Buffer[] = []
  while (at + 8 <= png.length) {
    const length = png.readUInt32BE(at)
    const type = png.toString('latin1', at + 4, at + 8)
    const body = png.subarray(at + 8, at + 8 + length)
    if (type === 'IHDR') header = body
    if (type === 'IDAT') parts.push(body)
    at += 12 + length
  }
  if (header === undefined) throw new Error('the PNG has no IHDR chunk')
  const bpp = BYTES_PER_PIXEL[header.readUInt8(9)]
  if (header.readUInt8(8) !== 8 || bpp === undefined || header.readUInt8(12) !== 0) {
    throw new Error('the PNG is not 8-bit RGB or RGBA without interlace')
  }
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)]
  return { width, height, bpp, data: inflateSync(Buffer.concat(parts)) }
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft
  const toLeft = Math.abs(estimate - left)
  const toUp = Math.abs(estimate - up)
  const toUpLeft = Math.abs(estimate - upLeft)
  if (toLeft <= toUp && toLeft <= toUpLeft) return left
  return toUp <= toUpLeft ? up : upLeft
}

/** The value a PNG filter predicts for a byte from its left, upper and upper-left neighbours. */
function predict(filter: number, left: number, up: number, upLeft: number): number {
  if (filter === 1) return left
  if (filter === 2) return up
  if (filter === 3) return (left + up) >> 1
  if (filter === 4) return paeth(left, up, upLeft)
  return 0
}

/** The image's pixel bytes, row after row, without the filter bytes. */
function unfilter({ width, height, bpp, data }: Image): Buffer {
  const stride = width * bpp
  const out = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = data.readUInt8(y * (stride + 1))
    for (let x = 0; x < stride; x++) {
      const at = y * stride + x
      const left = x >= bpp ? out.readUInt8(at - bpp) : 0
      const up = y > 0 ? out.readUInt8(at - stride) : 0
      const upLeft = x >= bpp && y > 0 ? out.readUInt8(at - stride - bpp) : 0
      const raw = data.readUInt8(y * (stride + 1) + 1 + x)
      out[at] = (raw + predict(filter, left, up, upLeft)) & 0xff
    }
  }
  return out
}

/** The distinct colours in `png`, counted up to `max`. */
export function countColours(png: Buffer, max: number): number {
  const image = readImage(png)
  const pixels = unfilter(image)
  const seen = new Set<string>()
  for (let at = 0; at < pixels.length && seen.size < max; at += image.bpp) {
    seen.add(pixels.toString('hex', at, at + image.bpp))
  }
  return seen.size
}

/** The pixels of `png` one by one: its size and the red, green and blue at a point. */
export function pixelsOf(png: Buffer) {
  const image = readImage(png)
  const data = unfilter(image)
  const { width, height, bpp } = image
  return {
    width,
    height,
    at(x: number, y: number): readonly [number, number, number] {
      const at = (y * width + x) * bpp
      return [data.readUInt8(at), data.readUInt8(at + 1), data.readUInt8(at + 2)]
    },
  }
}

/** The share of the pixels of the lower half that differ between `a` and `b`, two frames of one
 * size: the touch screen of a Gen 5 frame, which holds both screens one above the other. */
export function changedBelow(a: Buffer, b: Buffer): number {
  const [one, two] = [readImage(a), readImage(b)]
  if (one.width !== two.width || one.height !== two.height || one.bpp !== two.bpp) {
    throw new Error('the two frames differ in size')
  }
  const [first, second] = [unfilter(one), unfilter(two)]
  const start = Math.floor(one.height / 2) * one.width * one.bpp
  let changed = 0
  for (let at = start; at < first.length; at += one.bpp) {
    if (first.compare(second, at, at + one.bpp, at, at + one.bpp) !== 0) changed += 1
  }
  return changed / ((first.length - start) / one.bpp)
}
