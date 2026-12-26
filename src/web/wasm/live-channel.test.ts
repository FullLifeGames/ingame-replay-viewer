import { describe, expect, it } from 'vitest'

import { SIDE, STREAM_OFFSET } from '../../gen3/stream/format'
import type { SlotDescription } from '../../patch/slot'
import progressHeader from '../../../rom/gen3/include/replay_progress.h?raw'
import liveHeader from '../../../rom/gen3/include/replay_live.h?raw'
import readsHeader from '../../../rom/gen3/wasm/include/irv_wasm_read.h?raw'
import { blockingFrame, frameSteps, type GameModule } from './game'
import { readLive, readLiveLayout } from './live'
import {
  appendPart,
  askClose,
  createLiveShared,
  liveRoom,
  liveSide,
  LiveRoomError,
  partsWritten,
  readLiveMirror,
  readLiveParties,
  readLiveOutcome,
} from './live-channel'
import { readProgressLayout } from './progress'
import { createShared, grant } from './protocol'
import { readReadIds } from './reads'

const LAYOUT = readProgressLayout(progressHeader)
const LIVE_LAYOUT = readLiveLayout(liveHeader)
const READ_IDS = readReadIds(readsHeader)
const SLOT = 0x1000
const LIVE = 0x2800
const PROGRESS = 0x3000
const PIXELS = 0x4000
// The stream in the module's slot: its header, then the held instructions from INSTRUCTIONS on.
const STREAM = SLOT + 0x20
const INSTRUCTIONS = 0x10

/** The worker's frame hook, built as worker.ts and game-run.ts build it. */
const frameHandler = (...given: Parameters<typeof frameSteps>) =>
  blockingFrame(frameSteps(...given), new Int32Array(given[1].control))

// The ROM's slot as replay-slot.json gives it: the slot at 0x3000 of the ROM image.
const ROM_SLOT: SlotDescription = {
  slotVersion: 1,
  magic: 'IRV_SLOT',
  offset: 0x3000,
  size: 0x100,
  headerSize: 0x20,
  lengthOffset: 0x3010,
  streamOffset: 0x3020,
  capacity: 0xe0,
  romSha1: '0'.repeat(40),
  romSize: 0x2000000,
}

// A module whose slot holds a live stream with `held` bytes of instructions.
function liveGame(held: number[]): GameModule {
  const memory = new Uint8Array(PIXELS + 240 * 160 * 2)
  const view = new DataView(memory.buffer, STREAM)
  view.setUint32(STREAM_OFFSET.instructionsOffset, INSTRUCTIONS, true)
  view.setUint32(STREAM_OFFSET.instructionsLength, held.length, true)
  memory.set(held, STREAM + INSTRUCTIONS)
  return {
    HEAPU8: memory,
    HEAPU16: new Uint16Array(memory.buffer),
    _AgbMain: () => undefined,
    _IrvWasm_Slot: () => SLOT,
    _IrvWasm_Progress: () => PROGRESS,
    _IrvWasm_Live: () => LIVE,
    _IrvWasm_PartyValue: () => 0,
    _IrvWasm_SlotAt: () => 0,
    _IrvWasm_Outcome: () => 0,
  }
}

// One run: the shared buffers with a live channel of `room` bytes, and its frame hook.
function liveRun(game: GameModule, room: number) {
  const shared = createShared(16)
  const live = createLiveShared(room)
  grant(new Int32Array(shared.control), undefined)
  const side = liveSide(live, LIVE_LAYOUT, ROM_SLOT, READ_IDS)
  return { live, onFrame: frameHandler(() => game, shared, LAYOUT, side) }
}

const instructions = (game: GameModule, length: number) => [
  ...game.HEAPU8.subarray(STREAM + INSTRUCTIONS, STREAM + INSTRUCTIONS + length),
]
const heldLength = (game: GameModule) =>
  new DataView(game.HEAPU8.buffer, STREAM).getUint32(STREAM_OFFSET.instructionsLength, true)

describe('a part the page appends', () => {
  it('shows in the stream after one frame, after the held bytes, with the length grown', () => {
    const game = liveGame([1, 2, 3])
    const { live, onFrame } = liveRun(game, 16)
    appendPart(live, Uint8Array.of(4, 5))
    appendPart(live, Uint8Array.of(6, 7, 8))
    expect(heldLength(game)).toBe(3)
    onFrame(PIXELS)
    expect(heldLength(game)).toBe(8)
    expect(instructions(game, 9)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0])
    appendPart(live, Uint8Array.of(9))
    onFrame(PIXELS)
    onFrame(PIXELS)
    expect(heldLength(game)).toBe(9)
    expect(instructions(game, 10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 0])
  })

  it('is refused with a sentence past the room, and nothing of it is written', () => {
    const game = liveGame([1])
    const { live, onFrame } = liveRun(game, 4)
    appendPart(live, Uint8Array.of(2, 3, 4))
    expect(() => {
      appendPart(live, Uint8Array.of(5, 6))
    }).toThrow(
      new LiveRoomError(
        'The next part has 2 bytes, and the replay slot has room for 1 more. The battle stops here.',
      ),
    )
    onFrame(PIXELS)
    expect(heldLength(game)).toBe(4)
    expect(instructions(game, 5)).toEqual([1, 2, 3, 4, 0])
  })

  it("gets the room the slot leaves after the stream's held bytes", () => {
    expect(liveRoom(ROM_SLOT, new Uint8Array(0x60))).toBe(0x80)
  })
})

// A foe comes into the game by a MON in the part's bytes (#258), so a part is its bytes alone.
describe('the tables of a live stream', () => {
  it('stay as the start wrote them, whatever parts follow', () => {
    const game = liveGame([1])
    const { live, onFrame } = liveRun(game, 16)
    const tables = () => [...game.HEAPU8.slice(STREAM + 0x14, STREAM + 0x164)]
    const before = tables()
    appendPart(live, Uint8Array.of(2))
    onFrame(PIXELS)
    expect(tables()).toEqual(before)
    expect(heldLength(game)).toBe(2)
  })
})

describe('the close word and the mirror', () => {
  it('reach gReplayLive.close after the frame, once for each word the page writes', () => {
    const game = liveGame([1])
    const { live, onFrame } = liveRun(game, 4)
    onFrame(PIXELS)
    expect(readLive(game.HEAPU8, LIVE, LIVE_LAYOUT).close).toBe(0)
    askClose(live, 3)
    onFrame(PIXELS)
    expect(readLive(game.HEAPU8, LIVE, LIVE_LAYOUT).close).toBe(3)
    // The interpreter's own writes stand until the page asks again.
    new DataView(game.HEAPU8.buffer, LIVE).setUint16(LIVE_LAYOUT.offsets.close, 0, true)
    onFrame(PIXELS)
    expect(readLive(game.HEAPU8, LIVE, LIVE_LAYOUT).close).toBe(0)
    askClose(live, 4)
    onFrame(PIXELS)
    expect(readLive(game.HEAPU8, LIVE, LIVE_LAYOUT).close).toBe(4)
  })

  it("show the live block's menu, state, end, slot, gimmick and target after the frame", () => {
    const game = liveGame([1])
    const { live, onFrame } = liveRun(game, 4)
    expect(readLiveMirror(live)).toEqual({
      menu: 0,
      state: 'idle',
      end: 'none',
      slot: 0,
      gimmick: false,
      target: 0,
    })
    const view = new DataView(game.HEAPU8.buffer, LIVE)
    const { offsets, states, ends } = LIVE_LAYOUT
    view.setUint16(offsets.menu, 2, true)
    view.setUint8(offsets.state, states.ended)
    view.setUint8(offsets.end, ends.switch)
    view.setUint8(offsets.slot, 4)
    view.setUint8(offsets.gimmick, 1)
    view.setUint8(offsets.target, 3)
    onFrame(PIXELS)
    expect(readLiveMirror(live)).toEqual({
      menu: 2,
      state: 'ended',
      end: 'switch',
      slot: 4,
      gimmick: true,
      target: 3,
    })
    view.setUint8(offsets.end, ends.back)
    onFrame(PIXELS)
    expect(readLiveMirror(live).end).toBe('back')
  })
})

describe('the battle’s outcome (#194)', () => {
  it('shows as none until the module’s END set it, and by its name after that frame', () => {
    const game = liveGame([1])
    let outcome = READ_IDS.outcomes.none
    game._IrvWasm_Outcome = () => outcome
    const { live, onFrame } = liveRun(game, 4)
    expect(readLiveOutcome(live)).toBe('none')
    onFrame(PIXELS)
    expect(readLiveOutcome(live)).toBe('none')
    outcome = READ_IDS.outcomes.farWon
    onFrame(PIXELS)
    expect(readLiveOutcome(live)).toBe('farWon')
  })
})

// The run in the battle room compares these with Showdown's requests at each menu (#261).
describe('both parties of the game', () => {
  // Side, slot and value make a number that no other place of either party holds.
  const partyGame = () => {
    const game = liveGame([1])
    const held = { turn: 0, reads: 0 }
    game._IrvWasm_PartyValue = (side, slot, what) => {
      held.reads += 1
      return held.turn * 1000 + side * 100 + slot * 10 + what
    }
    return { game, held }
  }

  const monAt = (turn: number, side: number, slot: number) => {
    const of = (what: number) => turn * 1000 + side * 100 + slot * 10 + what
    const { species, level, hp, maxHp, status } = READ_IDS.what
    return {
      species: of(species),
      level: of(level),
      hp: of(hp),
      maxHp: of(maxHp),
      status: of(status),
    }
  }

  const partiesAt = (menu: number, turn: number) => ({
    menu,
    near: [0, 1, 2, 3, 4, 5].map((slot) => monAt(turn, SIDE.near, slot)),
    far: [0, 1, 2, 3, 4, 5].map((slot) => monAt(turn, SIDE.far, slot)),
  })

  const open = (game: GameModule, menu: number, state = LIVE_LAYOUT.states.open) => {
    const view = new DataView(game.HEAPU8.buffer, LIVE)
    view.setUint16(LIVE_LAYOUT.offsets.menu, menu, true)
    view.setUint8(LIVE_LAYOUT.offsets.state, state)
  }

  it('are none before the first menu, and read nothing until then', () => {
    const { game, held } = partyGame()
    const { live, onFrame } = liveRun(game, 4)
    expect(readLiveParties(live)).toBeUndefined()
    onFrame(PIXELS)
    onFrame(PIXELS)
    expect(readLiveParties(live)).toBeUndefined()
    expect(held.reads).toBe(0)
  })

  it('stand as in the frame in which a menu opened, until the next one opens', () => {
    const { game, held } = partyGame()
    const { live, onFrame } = liveRun(game, 4)
    held.turn = 1
    open(game, 1)
    onFrame(PIXELS)
    expect(readLiveParties(live)).toEqual(partiesAt(1, 1))
    const reads = held.reads
    held.turn = 2
    onFrame(PIXELS)
    open(game, 1, LIVE_LAYOUT.states.ended)
    onFrame(PIXELS)
    expect(held.reads).toBe(reads)
    expect(readLiveParties(live)).toEqual(partiesAt(1, 1))
    held.turn = 3
    open(game, 2)
    onFrame(PIXELS)
    expect(readLiveParties(live)).toEqual(partiesAt(2, 3))
  })
})

describe('partsWritten', () => {
  it('holds each part in the order the page appended it, whether the worker took it or not', () => {
    const live = createLiveShared(8)
    expect([...partsWritten(live)]).toEqual([])
    appendPart(live, new Uint8Array([1, 2]))
    appendPart(live, new Uint8Array([3]))
    expect([...partsWritten(live)]).toEqual([1, 2, 3])
  })
})
