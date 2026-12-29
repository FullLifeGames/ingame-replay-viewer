// What a live stream asks of its ending (#192), checked by the encoder and the decoder alike. A
// replay holds one END, last. A live stream grows by parts, so it ends with END, or with the CHOOSE
// or the PART_END (#265) that waits for the next part.
import { Gen3Error } from '../errors'
import type { Instruction, Stream } from './instructions'

/** Whether a live stream may hold `op` last, to wait there for its next part. */
const waits = (op: Instruction['op'] | undefined): boolean => op === 'choose' || op === 'partEnd'

/** The one END a stream holds is its last instruction, and a live stream may end with CHOOSE or
 * PART_END. */
export function checkEnding({ live, instructions }: Stream): void {
  const ends = instructions.filter((instruction) => instruction.op === 'end').length
  const last = instructions.at(-1)?.op
  if (live === true && waits(last) && ends === 0) return
  if (ends !== 1 || last !== 'end') {
    const held = live === true ? ' or, live, with the CHOOSE or PART_END that waits for a part' : ''
    throw new Gen3Error(`a stream ends with its one END${held}, this one has ${String(ends)}`)
  }
}

/** The ending of decoded instructions, which the decoder reads without the stream around them. It
 * has refused bytes after an END already. */
export function checkDecodedEnding(live: boolean, instructions: readonly Instruction[]): void {
  if (live && waits(instructions.at(-1)?.op)) return
  if (instructions.at(-1)?.op !== 'end') throw new Gen3Error('the stream does not end with END')
}
