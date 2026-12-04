// The numbers in a write's bytes, for the derivations' compare (scripts/gen5-derived.ts, #158). A
// run of one to four bytes is one number, a 0 among them: the writes give a pointer, a count or a
// constant in its field's width. A longer run is a struct, a text or code and holds a number per
// word. The packed commands hold one per halfword, as each opens with its number in two bytes.
// In both a 0 is padding and names nothing. Single bytes are never compared inside a wider number,
// where one meets the real one by chance.

/** The bytes of one number at most. */
const WORD = 4

/** The write that carries packed commands, and the bytes of its numbers. */
const PACKED = { field: 'sendCmd.data', width: 2 }

/** The little-endian number of each `width` bytes; the last one takes the bytes that are left. */
const numbersOf = (bytes: readonly number[], width: number) =>
  Array.from({ length: Math.ceil(bytes.length / width) }, (_, index) =>
    bytes
      .slice(index * width, (index + 1) * width)
      .reduceRight((value, byte) => value * 256 + byte, 0),
  )

/** The path below `bytes` of each number in the write of `field` that equals the real write's
 * number at the same place: its byte, or nothing where the run is one number. */
export function equalBytes(
  field: string,
  ours: readonly number[],
  real: readonly number[],
): string[] {
  const width = field === PACKED.field ? PACKED.width : WORD
  const single = width === WORD && ours.length <= WORD
  const others = numbersOf(real, width)
  return numbersOf(ours, width).flatMap((value, index) => {
    if (value !== others[index] || (value === 0 && !single)) return []
    return [single ? '' : `.${String(index * width)}`]
  })
}
