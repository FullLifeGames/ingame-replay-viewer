// The live channel (#192): what a live battle's page and its worker share beside protocol.ts's
// buffers. The worker reads no message after the start, so the parts of the stream, the close word
// and the live block (live.ts) go through one more buffer: Int32 words at the indexes
// of WORD, then a byte area as large as the room the slot leaves after the stream's held bytes.
// The page writes a part's bytes into the area, then raises the written word. Between two frames
// the worker copies the new bytes after the stream's held instructions and raises the stream
// header's instructions length, which the interpreter reads again at the held end
// (rom/gen3/README.md); it writes the close word into gReplayLive and mirrors the live block and the
// battle's outcome into the words. A part may correct a foe's species and shininess in the stream's
// far table (#251, #252): the page writes both into the slot's word before the part's bytes, and the
// worker into the table before it raises the length. DOM-free.
import {
  MON_OFFSET,
  type MonFix,
  monOffset,
  STREAM,
  STREAM_OFFSET,
} from '../../gen3/stream/format.ts'
import type { SlotDescription } from '../../patch/slot.ts'
import type { GameModule } from './game.ts'
import { closeMenu, END_NAMES, type Live, type LiveLayout, readLive, STATE_NAMES } from './live.ts'
import { newBuffer, type RunMemory } from './protocol.ts'
import { type Outcome, OUTCOMES, type ReadIds, readOutcome } from './reads.ts'

/** The channel's words: what the page wrote and asked, what the worker took and saw. */
const WORD = {
  /** The bytes of parts the page wrote into the area. */
  written: 0,
  /** The bytes of parts the worker copied into the stream. */
  taken: 1,
  /** The menu number the page asks to close, 0 for none. */
  close: 2,
  menu: 3,
  state: 4,
  end: 5,
  slot: 6,
  gimmick: 7,
  target: 8,
  outcome: 9,
  /** A word for each far party slot: what a part corrects there (`fixWord`), 0 for nothing. The last
   * one, as it stands for `STREAM.partySize` words. */
  fixes: 10,
} as const

const AREA = 4 * (WORD.fixes + STREAM.partySize)

/** A fix in its slot's word: the species in the low half, which is never 0, the shininess above. */
const SHINY = 0x10000
const fixWord = ({ species, shiny }: MonFix) => species + (shiny ? SHINY : 0)

/** The live block as the page sees it after a frame: the close word stays the page's own. */
export type LiveMirror = Omit<Live, 'close'>

/** A part that does not fit the room the slot has left. */
export class LiveRoomError extends Error {
  override name = 'LiveRoomError'
}

/** The bytes the slot holds after `stream`: the room for every part of the battle. */
export const liveRoom = (slot: SlotDescription, stream: Uint8Array): number =>
  slot.capacity - stream.length

/** A fresh channel for one live battle, with room for `room` bytes of parts. */
export function createLiveShared(room: number, memory: RunMemory = 'shared'): ArrayBufferLike {
  return newBuffer(AREA + room, memory)
}

const wordsOf = (live: ArrayBufferLike) => new Int32Array(live, 0, AREA / 4)

/**
 * The page's side: appends a part after the parts before it. What it corrects and its bytes go
 * first, then the written word, so the worker never reads a part half written. A part past the
 * room is refused whole.
 */
export function appendPart(
  live: ArrayBufferLike,
  part: Uint8Array,
  fixes: readonly MonFix[] = [],
): void {
  const words = wordsOf(live)
  const written = Atomics.load(words, WORD.written)
  const left = live.byteLength - AREA - written
  if (part.length > left) {
    throw new LiveRoomError(
      `The next part has ${String(part.length)} bytes, and the replay slot has room for ` +
        `${String(left)} more. The battle stops here.`,
    )
  }
  for (const fix of fixes) Atomics.store(words, WORD.fixes + fix.slot, fixWord(fix))
  new Uint8Array(live, AREA + written, part.length).set(part)
  Atomics.store(words, WORD.written, written + part.length)
}

/** The bytes of every part the page appended so far, for the checks of what the game received. */
export function partsWritten(live: ArrayBufferLike): Uint8Array {
  return new Uint8Array(live, AREA, Atomics.load(wordsOf(live), WORD.written))
}

/** The page's side: asks the interpreter to close the menu with this number. */
export function askClose(live: ArrayBufferLike, menu: number): void {
  Atomics.store(wordsOf(live), WORD.close, menu)
}

// The worker writes a name's index alone, so any other word is a fault of the channel.
function nameAt<K extends string>(names: readonly K[], index: number): K {
  const name = names[index]
  if (name === undefined) throw new Error(`live channel: no name at ${String(index)}`)
  return name
}

/** The page's side: the live block as the worker saw it after the last frame. */
export function readLiveMirror(live: ArrayBufferLike): LiveMirror {
  const words = wordsOf(live)
  const word = (name: keyof typeof WORD) => Atomics.load(words, WORD[name])
  return {
    menu: word('menu'),
    state: nameAt(STATE_NAMES, word('state')),
    end: nameAt(END_NAMES, word('end')),
    slot: word('slot'),
    gimmick: word('gimmick') !== 0,
    target: word('target'),
  }
}

/** The page's side: the battle's outcome as the worker saw it after the last frame; `none` until
 * the game played the END. */
export function readLiveOutcome(live: ArrayBufferLike): Outcome {
  return nameAt(OUTCOMES, Atomics.load(wordsOf(live), WORD.outcome))
}

/** The worker's side, called by the frame hook (game.ts) around its wait for the page. */
export interface LiveSide {
  /** Before the wait: mirrors the live block and the outcome for the page. */
  beforeTick(module: GameModule): void
  /** After the wait: the new parts and the close word, for the next frame. */
  afterTick(module: GameModule): void
}

/**
 * The worker's side of `live` for a module whose slot `slot` (replay-slot.json) describes, with
 * the live block's layout from replay_live.h and the outcome's ids from irv_wasm_read.h.
 */
export function liveSide(
  live: ArrayBufferLike,
  layout: LiveLayout,
  slot: SlotDescription,
  ids: ReadIds,
): LiveSide {
  const words = wordsOf(live)
  let sentClose = 0
  return {
    beforeTick: (module) => {
      const seen = readLive(module.HEAPU8, module._IrvWasm_Live(), layout)
      Atomics.store(words, WORD.menu, seen.menu)
      Atomics.store(words, WORD.state, STATE_NAMES.indexOf(seen.state))
      Atomics.store(words, WORD.end, END_NAMES.indexOf(seen.end))
      Atomics.store(words, WORD.slot, seen.slot)
      Atomics.store(words, WORD.gimmick, seen.gimmick ? 1 : 0)
      Atomics.store(words, WORD.target, seen.target)
      Atomics.store(words, WORD.outcome, OUTCOMES.indexOf(readOutcome(module, ids)))
    },
    afterTick: (module) => {
      takeParts(module, live, slot)
      const close = Atomics.load(words, WORD.close)
      if (close === sentClose) return
      closeMenu(module.HEAPU8, module._IrvWasm_Live(), layout, close)
      sentClose = close
    },
  }
}

// Each fix the page's words hold goes into its record of the far table. A word stays, so it is
// written again with each later part, which changes nothing.
function correctTable(words: Int32Array, stream: DataView): void {
  for (let slot = 0; slot < STREAM.partySize; slot += 1) {
    const fix = Atomics.load(words, WORD.fixes + slot)
    if (fix === 0) continue
    const mon = monOffset('far', slot)
    stream.setUint16(mon + MON_OFFSET.species, fix % SHINY, true)
    stream.setUint8(mon + MON_OFFSET.shiny, fix < SHINY ? 0 : 1)
  }
}

// What the page's parts correct goes into the far table and the bytes it wrote since the last
// frame after the stream's held instructions, then the header's instructions length grows by them
// (D3: table and bytes first, then the length).
function takeParts(module: GameModule, live: ArrayBufferLike, slot: SlotDescription): void {
  const words = wordsOf(live)
  const written = Atomics.load(words, WORD.written)
  const taken = Atomics.load(words, WORD.taken)
  if (written === taken) return
  const stream = module._IrvWasm_Slot() + slot.streamOffset - slot.offset
  const header = new DataView(module.HEAPU8.buffer, module.HEAPU8.byteOffset + stream)
  const offset = header.getUint32(STREAM_OFFSET.instructionsOffset, true)
  const length = header.getUint32(STREAM_OFFSET.instructionsLength, true)
  correctTable(words, header)
  module.HEAPU8.set(new Uint8Array(live, AREA + taken, written - taken), stream + offset + length)
  header.setUint32(STREAM_OFFSET.instructionsLength, length + written - taken, true)
  Atomics.store(words, WORD.taken, written)
}
