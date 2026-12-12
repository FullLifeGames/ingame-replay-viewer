// What a live stream asks of its ending and its battle type (#192), checked by the encoder and the
// decoder alike. A replay holds one END, last. A live stream grows by parts, so it ends with END
// or with the CHOOSE that waits for the next part, and a single alone can be live.
import { Gen3Error } from '../errors'
import type { Instruction, Stream } from './instructions'

/** The one END a stream holds is its last instruction, and a live stream may end with CHOOSE. */
export function checkEnding({ live, instructions }: Stream): void {
  const ends = instructions.filter((instruction) => instruction.op === 'end').length
  const last = instructions.at(-1)?.op
  if (live === true && last === 'choose' && ends === 0) return
  if (ends !== 1 || last !== 'end') {
    const held = live === true ? ' or, live, with the CHOOSE that waits for a part' : ''
    throw new Gen3Error(`a stream ends with its one END${held}, this one has ${String(ends)}`)
  }
}

/** The ending of decoded instructions, which the decoder reads without the stream around them. It
 * has refused bytes after an END already. */
export function checkDecodedEnding(live: boolean, instructions: readonly Instruction[]): void {
  if (live && instructions.at(-1)?.op === 'choose') return
  if (instructions.at(-1)?.op !== 'end') throw new Gen3Error('the stream does not end with END')
}

/** A live stream is a single's: a menu opens in a single alone (order rule 8). */
export function checkLiveBattleType({ live, battleType }: Stream): void {
  if (live === true && battleType !== 'single') {
    throw new Gen3Error('a live stream is a single, this one is a double')
  }
}
