import { afterEach, describe, expect, it, vi } from 'vitest'

import { readSlotHeaderLayout, type SlotDescription, SlotMismatchError } from '../../patch/slot'
import header from '../../../rom/gen3/include/replay_progress.h?raw'
import slotHeader from '../../../rom/gen3/include/replay_slot.h?raw'
import { FRAME_BYTES } from './frame'
import { claimFrame, frameBuffer, readFrame } from './frame-swap'
import { blockingFrame, frameSteps, writeStream } from './game'
import type { GameModule } from './game'
import { KEY, KEYINPUT, KEYS_MASK } from './keys'
import { OPENING_FRAMES } from './opening'
import { readProgressLayout } from './progress'
import {
  CONTROL,
  createShared,
  grant,
  holdKeys,
  readOpening,
  readStatus,
  writeOpening,
} from './protocol'

const LAYOUT = readProgressLayout(header)
const SLOT_LAYOUT = readSlotHeaderLayout(slotHeader)
const SLOT = 0x1000
const PROGRESS = 0x3000
const LIVE = 0x3800
const PIXELS = 0x4000
const MAGIC = 'IRV_SLOT'

/** The worker's frame hook, built as worker.ts and game-run.ts build it. */
const frameHandler = (...given: Parameters<typeof frameSteps>) =>
  blockingFrame(frameSteps(...given), new Int32Array(given[1].control))

// The ROM's slot description as replay-slot.json gives it: the slot at 0x3000 of the ROM image.
const ROM_SLOT: SlotDescription = {
  slotVersion: 1,
  magic: MAGIC,
  offset: 0x3000,
  size: 0x100,
  headerSize: 0x20,
  lengthOffset: 0x3010,
  streamOffset: 0x3020,
  capacity: 0xe0,
  romSha1: '0'.repeat(40),
  romSize: 0x2000000,
}

// The module's slot with the header its build wrote (rom/gen3/src/replay_slot.c).
// `memorySize` reaches KEYINPUT for the spec of the key word alone: untouched pages cost nothing,
// but 64 MB in every case would.
function fakeGame(
  slot: { version?: number; size?: number } = {},
  memorySize = PIXELS + FRAME_BYTES,
): GameModule {
  const memory = new Uint8Array(memorySize)
  memory.set(new TextEncoder().encode(MAGIC), SLOT)
  const view = new DataView(memory.buffer, SLOT)
  view.setUint16(0x08, slot.version ?? 1, true)
  view.setUint16(0x0a, 0x20, true)
  view.setUint32(0x0c, slot.size ?? 0x100, true)
  memory.fill(0xee, SLOT + 0x40, SLOT + 0x100)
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

describe('the stream in the module', () => {
  it("lands at the module's slot with its length, by the layout of the ROM's slot", () => {
    const game = fakeGame()
    writeStream(game, ROM_SLOT, Uint8Array.of(1, 2, 3), SLOT_LAYOUT)
    const view = new DataView(game.HEAPU8.buffer)
    expect(view.getUint32(SLOT + 0x10, true)).toBe(3)
    expect([...game.HEAPU8.subarray(SLOT + 0x20, SLOT + 0x24)]).toEqual([1, 2, 3, 0])
    expect(game.HEAPU8[SLOT + 0xff]).toBe(0)
    expect(game.HEAPU8[SLOT + 0x100]).toBe(0)
    expect(view.getUint32(SLOT + 0x0c, true)).toBe(0x100)
  })

  it('is refused when it does not fit the slot or the slot has no magic', () => {
    expect(() => {
      writeStream(fakeGame(), ROM_SLOT, new Uint8Array(0xe1), SLOT_LAYOUT)
    }).toThrow('the stream has 225 bytes, the replay slot holds 224')
    const game = fakeGame()
    game.HEAPU8.fill(0, SLOT, SLOT + 8)
    expect(() => {
      writeStream(game, ROM_SLOT, Uint8Array.of(1), SLOT_LAYOUT)
    }).toThrow(
      /^no IRV_SLOT magic at the start of the slot: it is not the slot the description names$/,
    )
  })

  it("is refused when the module's slot is larger than replay-slot.json says", () => {
    const game = fakeGame({ size: 0x20000 })
    expect(() => {
      writeStream(game, ROM_SLOT, Uint8Array.of(1), SLOT_LAYOUT)
    }).toThrow(
      new SlotMismatchError(
        'the slot gives slot size 0x20000 and replay-slot.json gives 0x100, so they come from ' +
          'different builds. Run npm run rom:build, npm run wasm:build -- --compile, ' +
          'npm run wasm:convert and npm run wasm:build -- --link again, in that order.',
      ),
    )
    expect(game.HEAPU8[SLOT + 0x20]).toBe(0)
  })

  it("is refused when the module's slot has another version than replay-slot.json", () => {
    expect(() => {
      writeStream(fakeGame({ version: 2 }), ROM_SLOT, Uint8Array.of(1), SLOT_LAYOUT)
    }).toThrow(
      'the slot gives version 2 and replay-slot.json gives 1, so they come from different ' +
        'builds. Run npm run rom:build, npm run wasm:build -- --compile, npm run wasm:convert ' +
        'and npm run wasm:build -- --link again, in that order.',
    )
  })
})

describe('the frame hook', () => {
  it('widens the frame into the shared buffer and reports the frame and the progress', () => {
    const game = fakeGame()
    const shared = createShared(16)
    const control = new Int32Array(shared.control)
    game.HEAPU16.fill(31, PIXELS >> 1, (PIXELS >> 1) + 240 * 160)
    const view = new DataView(game.HEAPU8.buffer, PROGRESS)
    view.setUint16(LAYOUT.offsets.done, 7, true)
    view.setUint8(LAYOUT.offsets.playing, 1)
    grant(control, 2)
    const onFrame = frameHandler(() => game, shared, LAYOUT)
    onFrame(PIXELS)
    const page = new Uint8ClampedArray(FRAME_BYTES)
    readFrame(control, shared.frames, page)
    expect([...page.subarray(0, 4)]).toEqual([0xff, 0, 0, 0xff])
    expect(readStatus(control)).toMatchObject({ frame: 1, done: 7, playing: true })
    view.setUint8(LAYOUT.offsets.finished, 1)
    onFrame(PIXELS)
    expect(readStatus(control)).toMatchObject({ frame: 2, finishedAt: 2, finished: true })
  })

  it('plays on at fast without a grant', () => {
    const game = fakeGame()
    const shared = createShared(16)
    const control = new Int32Array(shared.control)
    grant(control, undefined)
    const onFrame = frameHandler(() => game, shared, LAYOUT)
    for (let i = 0; i < 5; i++) onFrame(PIXELS)
    expect(control[CONTROL.frame]).toBe(5)
  })

  it('widens each frame into the buffer the page does not hold, then puts it in front', () => {
    const game = fakeGame()
    const shared = createShared(16)
    const control = new Int32Array(shared.control)
    grant(control, undefined)
    const onFrame = frameHandler(() => game, shared, LAYOUT)
    game.HEAPU16.fill(31, PIXELS >> 1, (PIXELS >> 1) + 240 * 160)
    onFrame(PIXELS)
    expect(control[CONTROL.front]).toBe(1)
    expect([...frameBuffer(shared.frames, 1).subarray(0, 4)]).toEqual([0xff, 0, 0, 0xff])
    expect(claimFrame(control)).toBe(1)
    game.HEAPU16.fill(31 << 5, PIXELS >> 1, (PIXELS >> 1) + 240 * 160)
    onFrame(PIXELS)
    // The page still holds buffer 1, which keeps the frame it claimed.
    expect(control[CONTROL.front]).toBe(0)
    expect([...frameBuffer(shared.frames, 1).subarray(0, 4)]).toEqual([0xff, 0, 0, 0xff])
    expect([...frameBuffer(shared.frames, 0).subarray(0, 4)]).toEqual([0, 0xff, 0, 0xff])
  })
})

describe('the key word', () => {
  // KEYINPUT as the module's constructor leaves it: no key held.
  function keyGame(): GameModule {
    const game = fakeGame({}, KEYINPUT + 0x10)
    game.HEAPU16[KEYINPUT >> 1] = KEYS_MASK
    return game
  }

  it('reaches KEYINPUT as low bits before the next frame, and 0 leaves every key up', () => {
    const game = keyGame()
    const shared = createShared(16)
    const control = new Int32Array(shared.control)
    grant(control, undefined)
    const onFrame = frameHandler(() => game, shared, LAYOUT)
    onFrame(PIXELS)
    expect(game.HEAPU16[KEYINPUT >> 1]).toBe(0x3ff)
    holdKeys(control, KEY.A)
    onFrame(PIXELS)
    expect(game.HEAPU16[KEYINPUT >> 1]).toBe(0x3fe)
    holdKeys(control, KEY.A | KEY.DOWN)
    onFrame(PIXELS)
    expect(game.HEAPU16[KEYINPUT >> 1]).toBe(0x37e)
    holdKeys(control, 0)
    onFrame(PIXELS)
    expect(game.HEAPU16[KEYINPUT >> 1]).toBe(0x3ff)
  })

  it('reaches KEYINPUT while the page allows one frame at a time', () => {
    const game = keyGame()
    const shared = createShared(16)
    const control = new Int32Array(shared.control)
    grant(control, 1)
    holdKeys(control, KEY.START)
    frameHandler(() => game, shared, LAYOUT)(PIXELS)
    expect(game.HEAPU16[KEYINPUT >> 1]).toBe(KEYS_MASK & ~KEY.START)
  })
})

describe('the frame hook while a jump opens (#217)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // The jump opens at instruction 3 and the page allows no frame. A wait is noted with the frame
  // it is for and then allowed, so a worker that waits too early fails here and does not hang.
  function jump() {
    const game = fakeGame()
    const shared = createShared(16)
    const control = new Int32Array(shared.control)
    writeOpening(control, 3)
    grant(control, 0)
    const waits: number[] = []
    vi.spyOn(Atomics, 'wait').mockImplementation(() => {
      waits.push(readStatus(control).frame)
      grant(control, readStatus(control).frame)
      return 'ok'
    })
    const view = new DataView(game.HEAPU8.buffer, PROGRESS)
    const onFrame = frameHandler(() => game, shared, LAYOUT)
    /** One frame of the game: its red `red`, with `done` instructions played. */
    const frame = (red: number, done: number) => {
      view.setUint16(LAYOUT.offsets.done, done, true)
      game.HEAPU16.fill(red, PIXELS >> 1, (PIXELS >> 1) + 240 * 160)
      onFrame(PIXELS)
    }
    const shown = () => {
      const page = new Uint8ClampedArray(FRAME_BYTES)
      readFrame(control, shared.frames, page)
      return [...page.subarray(0, 4)]
    }
    return { control, view, frame, shown, waits }
  }

  // Scene: the game needs five frames to get to the turn.
  it('shows nothing and waits for nothing until the turn is there: frame 1 is the sixth', () => {
    const { control, frame, shown, waits } = jump()
    for (const done of [0, 1, 1, 2, 2]) frame(1, done)
    expect(shown()).toEqual([0, 0, 0, 0])
    // The progress goes on, so a catch-up that traps says where it stopped.
    expect(readStatus(control)).toMatchObject({ frame: 0, done: 2 })
    expect(readOpening(control)).toBe(3)
    expect(waits).toEqual([])
    frame(31, 3)
    expect(shown()).toEqual([0xff, 0, 0, 0xff])
    expect(readStatus(control)).toMatchObject({ frame: 1, done: 3 })
    expect(readOpening(control)).toBe(0)
    expect(waits).toEqual([1])
    frame(31, 3)
    expect(readStatus(control).frame).toBe(2)
  })

  it.each(['error', 'finished'] as const)('opens on %s, so the page sees it', (word) => {
    const { control, view, frame } = jump()
    frame(1, 1)
    view.setUint8(LAYOUT.offsets[word], 1)
    frame(31, 1)
    expect(readStatus(control).frame).toBe(1)
    expect(readOpening(control)).toBe(0)
  })

  it('opens after its limit of frames, so a game that stalls is seen', () => {
    const { control, frame } = jump()
    for (let i = 0; i < OPENING_FRAMES; i++) frame(1, 1)
    expect(readStatus(control).frame).toBe(0)
    frame(31, 1)
    expect(readStatus(control).frame).toBe(1)
    expect(readOpening(control)).toBe(0)
  })
})
