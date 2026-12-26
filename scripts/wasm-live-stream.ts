// The live stream as a run without the game reads it (scripts/wasm-live.ts, #194): the first part
// and each part after it, decoded as the interpreter reads them once the page wrote the new length.
import { decodeStream } from '../src/gen3/stream/decode.ts'
import { STREAM_OFFSET } from '../src/gen3/stream/format.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'

export type ChooseOp = Extract<Instruction, { op: 'choose' }>

export class GrowingStream {
  private bytes = new Uint8Array()

  /** Holds `more` after the bytes before it, and gives the stream they make. */
  add(more: Uint8Array): Stream {
    this.bytes = new Uint8Array([...this.bytes, ...more])
    const header = new DataView(this.bytes.buffer)
    const offset = header.getUint32(STREAM_OFFSET.instructionsOffset, true)
    header.setUint32(STREAM_OFFSET.instructionsLength, this.bytes.length - offset, true)
    return decodeStream(this.bytes)
  }

  /** Every instruction so far. */
  instructions(): readonly Instruction[] {
    return decodeStream(this.bytes).instructions
  }

  /** The last CHOOSE: the menu the game has open, or opened last. */
  lastChoose(): ChooseOp {
    const last = decodeStream(this.bytes).instructions.findLast(({ op }) => op === 'choose')
    if (last === undefined) throw new Error('the stream holds no CHOOSE')
    return last as ChooseOp
  }
}
