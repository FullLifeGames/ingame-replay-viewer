// The SHA1 the page checks the user's dump and the patched ROM by (D11): the browser's own, and
// where the browser gives none, ours. A frame in Showdown's battle room over plain http has no
// crypto.subtle (#248). The hash says which file this is and protects nothing.

/** Web Crypto reads no view on a SharedArrayBuffer, which a cross-origin isolated page may hold. */
const onOwnBuffer = (bytes: Uint8Array): bytes is Uint8Array<ArrayBuffer> =>
  bytes.buffer instanceof ArrayBuffer

const rotate = (word: number, by: number) => (word << by) | (word >>> (32 - by))

/** The function of b, c and d for one of the 80 rounds, plus the round's constant (FIPS 180). */
function mix(round: number, b: number, c: number, d: number): number {
  if (round < 20) return ((b & c) | (~b & d)) + 0x5a827999
  if (round < 40) return (b ^ c ^ d) + 0x6ed9eba1
  if (round < 60) return ((b & c) | (b & d) | (c & d)) + 0x8f1bbcdc
  return (b ^ c ^ d) + 0xca62c1d6
}

/** `bytes` with the end mark, zeros and the length in bits: whole blocks of 64 bytes. */
function padded(bytes: Uint8Array): DataView {
  const blocks = new Uint8Array((Math.floor((bytes.length + 8) / 64) + 1) * 64)
  blocks.set(bytes)
  blocks[bytes.length] = 0x80
  const view = new DataView(blocks.buffer)
  view.setUint32(blocks.length - 8, Math.floor(bytes.length / 2 ** 29))
  view.setUint32(blocks.length - 4, bytes.length * 8)
  return view
}

/** The 80 words of the block at `start`, written into `words`. */
function schedule(message: DataView, start: number, words: DataView): void {
  for (let at = 0; at < 64; at += 4) words.setInt32(at, message.getInt32(start + at))
  for (let at = 64; at < 320; at += 4) {
    const mixed =
      words.getInt32(at - 12) ^
      words.getInt32(at - 32) ^
      words.getInt32(at - 56) ^
      words.getInt32(at - 64)
    words.setInt32(at, rotate(mixed, 1))
  }
}

function ownSha1(bytes: Uint8Array): Uint8Array {
  const message = padded(bytes)
  const words = new DataView(new ArrayBuffer(320))
  let [h0, h1, h2, h3, h4] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  for (let start = 0; start < message.byteLength; start += 64) {
    schedule(message, start, words)
    let [a, b, c, d, e] = [h0, h1, h2, h3, h4]
    for (let round = 0; round < 80; round++) {
      const next = (rotate(a, 5) + mix(round, b, c, d) + e + words.getInt32(round * 4)) | 0
      e = d
      d = c
      c = rotate(b, 30)
      b = a
      a = next
    }
    h0 = (h0 + a) | 0
    h1 = (h1 + b) | 0
    h2 = (h2 + c) | 0
    h3 = (h3 + d) | 0
    h4 = (h4 + e) | 0
  }
  const digest = new DataView(new ArrayBuffer(20))
  for (const [index, word] of [h0, h1, h2, h3, h4].entries()) digest.setInt32(index * 4, word)
  return new Uint8Array(digest.buffer)
}

async function digestOf(bytes: Uint8Array): Promise<Uint8Array> {
  // The DOM's types say crypto.subtle is always there; an insecure context leaves it out.
  if (!('subtle' in crypto)) return ownSha1(bytes)
  const data = onOwnBuffer(bytes) ? bytes : new Uint8Array(bytes)
  return new Uint8Array(await crypto.subtle.digest('SHA-1', data))
}

/** The SHA1 of `bytes` as 40 lowercase hex digits, the form rom/gen3/build.json holds. */
export async function sha1Hex(bytes: Uint8Array): Promise<string> {
  const digest = await digestOf(bytes)
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
