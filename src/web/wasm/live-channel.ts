// The live channel (#192): what a live battle's page and its worker share beside protocol.ts's
// buffers. The worker reads no message after the start, so the parts of the stream, the close word
// and the live block (live.ts) go through one more buffer: Int32 words at the indexes
// of WORD, then a byte area as large as the room the slot leaves after the stream's held bytes.
// The page writes a part's bytes into the area, then raises the written word. Between two frames
// the worker copies the new bytes after the stream's held instructions and raises the stream
// header's instructions length, which the interpreter reads again at the held end
// (rom/gen3/README.md); it writes the close word into gReplayLive and mirrors the live block and the
// battle's outcome into the words, and both parties in the frame in which a menu opened (#261).
// DOM-free.
import { SIDE, STREAM_OFFSET } from '../../gen3/stream/format.ts'
import type { SlotDescription } from '../../patch/slot.ts'
import type { GameModule } from './game.ts'
import { closeMenu, END_NAMES, type Live, type LiveLayout, readLive, STATE_NAMES } from './live.ts'
import { newBuffer, type RunMemory } from './protocol.ts'
import { type Outcome, OUTCOMES, type ReadIds, readMon, readOutcome } from './reads.ts'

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
  /** The menu at whose opening the party words were filled, 0 before the first. */
  partiesMenu: 10,
  /** The first of the party words: each side's six slots, each with PARTY_VALUES. */
  parties: 11,
} as const

/** What the words hold of a Pokémon, in their order. */
const PARTY_VALUES = ['species', 'level', 'hp', 'maxHp', 'status'] as const
const PARTY_SIDES = ['near', 'far'] as const
const PARTY_SLOTS = 6
const PARTY_WORDS = PARTY_SIDES.length * PARTY_SLOTS * PARTY_VALUES.length

const AREA = 4 * (WORD.parties + PARTY_WORDS)

/** A Pokémon of a party as the game holds it. */
export type PartyMon = ReturnType<typeof readMon>

/** Both parties by slot, as they stood in the frame in which menu `menu` opened. */
export interface LiveParties {
  readonly menu: number
  readonly near: readonly PartyMon[]
  readonly far: readonly PartyMon[]
}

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
 * The page's side: appends a part after the parts before it. Its bytes go first, then the written
 * word, so the worker never reads a part half written. A part past the room is refused whole.
 */
export function appendPart(live: ArrayBufferLike, part: Uint8Array): void {
  const words = wordsOf(live)
  const written = Atomics.load(words, WORD.written)
  const left = live.byteLength - AREA - written
  if (part.length > left) {
    throw new LiveRoomError(
      `The next part has ${String(part.length)} bytes, and the replay slot has room for ` +
        `${String(left)} more. The battle stops here.`,
    )
  }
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

const partyWord = (side: number, slot: number, value: number): number =>
  WORD.parties + (side * PARTY_SLOTS + slot) * PARTY_VALUES.length + value

/** The page's side: both parties as the game held them when its last menu opened; undefined before
 * the first menu. */
export function readLiveParties(live: ArrayBufferLike): LiveParties | undefined {
  const words = wordsOf(live)
  const menu = Atomics.load(words, WORD.partiesMenu)
  if (menu === 0) return undefined
  const party = (side: number): PartyMon[] =>
    Array.from({ length: PARTY_SLOTS }, (_, slot) => {
      const values = PARTY_VALUES.map((name, value) => [
        name,
        Atomics.load(words, partyWord(side, slot, value)),
      ])
      return Object.fromEntries(values) as PartyMon
    })
  const [near = [], far = []] = PARTY_SIDES.map((_, side) => party(side))
  return { menu, near, far }
}

/** Both parties into the words, then the menu they belong to. */
function fillParties(words: Int32Array, module: GameModule, ids: ReadIds, menu: number): void {
  for (const side of PARTY_SIDES) {
    for (let slot = 0; slot < PARTY_SLOTS; slot += 1) {
      const mon = readMon(module, ids, side, slot)
      PARTY_VALUES.forEach((name, value) => {
        Atomics.store(words, partyWord(SIDE[side], slot, value), mon[name])
      })
    }
  }
  Atomics.store(words, WORD.partiesMenu, menu)
}

/** The worker's side, called by the frame hook (game.ts) around its wait for the page. */
export interface LiveSide {
  /** Before the wait: mirrors the live block and the outcome for the page, and at a menu's opening
   * both parties. */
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
      // Once at each menu, and before the menu's number: a page that sees the menu has them.
      if (seen.state === 'open' && seen.menu !== Atomics.load(words, WORD.partiesMenu)) {
        fillParties(words, module, ids, seen.menu)
      }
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

// The bytes the page wrote since the last frame go after the stream's held instructions, then the
// header's instructions length grows by them (D3: bytes first, then the length).
function takeParts(module: GameModule, live: ArrayBufferLike, slot: SlotDescription): void {
  const words = wordsOf(live)
  const written = Atomics.load(words, WORD.written)
  const taken = Atomics.load(words, WORD.taken)
  if (written === taken) return
  const stream = module._IrvWasm_Slot() + slot.streamOffset - slot.offset
  const header = new DataView(module.HEAPU8.buffer, module.HEAPU8.byteOffset + stream)
  const offset = header.getUint32(STREAM_OFFSET.instructionsOffset, true)
  const length = header.getUint32(STREAM_OFFSET.instructionsLength, true)
  module.HEAPU8.set(new Uint8Array(live, AREA + taken, written - taken), stream + offset + length)
  header.setUint32(STREAM_OFFSET.instructionsLength, length + written - taken, true)
  Atomics.store(words, WORD.taken, written)
}
