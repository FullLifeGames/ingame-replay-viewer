// The game module as its hosts see it: the exports and imports of build/wasm/irv-emerald.js, the
// stream written into its slot, and the frame hook. DOM-free; the Node
// harness (scripts/wasm-run.ts) shares the module's shape.
import {
  checkSlotHeader,
  type SlotDescription,
  SlotMismatchError,
  type SlotHeaderLayout,
  writeReplaySlot,
} from '../../patch/slot.ts'
import { MODULE_BUILD_STEPS } from './files.ts'
import { widenFrame } from './frame.ts'
import { backBuffer, frameBuffer, publishFrame, waitUntilUnread } from './frame-swap.ts'
import { writeKeyInput } from './keys.ts'
import type { LiveSide } from './live-channel.ts'
import { openingGate } from './opening.ts'
import { readProgress, type ProgressLayout } from './progress.ts'
import { heldKeys, type RunBuffers, waitForTick, writeOpening, writeStatus } from './protocol.ts'

/** What a host uses of the module that build/wasm/irv-emerald.js instantiates. */
export interface GameModule {
  HEAPU8: Uint8Array
  HEAPU16: Uint16Array
  _AgbMain(): void
  _IrvWasm_Slot(): number
  _IrvWasm_Progress(): number
  /** gReplayLive, the live block (live.ts). */
  _IrvWasm_Live(): number
  /** One value of a party's Pokémon, by the ids of irv_wasm_read.h (reads.ts). */
  _IrvWasm_PartyValue(side: number, slot: number, what: number): number
  /** The party slot at a position, a `POSITION` of the stream (reads.ts). */
  _IrvWasm_SlotAt(position: number): number
  /** The battle's outcome once END has set it (reads.ts). */
  _IrvWasm_Outcome(): number
}

/**
 * The imports the module calls: the frame (irv_wasm_frame.c), the frame's sound
 * (irv_wasm_sound.c) and its two print lines.
 */
export interface ModuleHooks {
  /**
   * Gets the address of the frame's 240x160 BGR555 words. It may return, block, or throw an
   * object; never a number, which Emscripten's setjmp support reads as a longjmp.
   */
  irvFrame(pixels: number): void
  /**
   * Gets the address of `count` floats, the frame's sound as left and right pairs mixed at
   * `rate`. It returns before the game goes on, so a host copies what it keeps.
   */
  irvAudio(samples: number, count: number, rate: number): void
  print(line: string): void
  printErr(line: string): void
}

/**
 * Writes `stream` into the module's slot through the rule for a ROM (src/patch/slot.ts). The
 * module's slot has the layout of the ROM's, which `romSlot` (replay-slot.json) describes, so the
 * description is moved to the slot's own address. A `romSlot` that the slot's own header
 * contradicts comes from another build and is refused before anything is written, with the
 * build that makes both again.
 */
export function writeStream(
  game: GameModule,
  romSlot: SlotDescription,
  stream: Uint8Array,
  layout: SlotHeaderLayout,
): void {
  const at = game._IrvWasm_Slot()
  try {
    checkSlotHeader(game.HEAPU8.subarray(at), romSlot, layout)
  } catch (error) {
    if (!(error instanceof SlotMismatchError)) throw error
    throw new SlotMismatchError(`${error.message}. Run ${MODULE_BUILD_STEPS} again, in that order.`)
  }
  const slot: SlotDescription = {
    ...romSlot,
    offset: 0,
    lengthOffset: romSlot.lengthOffset - romSlot.offset,
    streamOffset: romSlot.streamOffset - romSlot.offset,
    romSize: romSlot.size,
  }
  const written = writeReplaySlot(game.HEAPU8.subarray(at, at + slot.size), slot, stream)
  game.HEAPU8.set(written, at)
}

/** What the frame hook does on either side of its wait for the page. */
export interface FrameSteps {
  /**
   * Hands frame `pixels` to the page and returns its number, which the page must allow; undefined
   * for a frame out of sight, which waits for nothing.
   */
  handOver(pixels: number): number | undefined
  /** After the wait: what the page wrote for the next frame. */
  goOn(): void
}

/**
 * The frame hook's work: the frame widened into the frame buffer the page does not copy and put in
 * front (frame-swap.ts), and the frame count and the progress into the control words. After the
 * wait the key word goes into KEYINPUT (keys.ts), so the next frame reads the keys the page holds;
 * at 0 that is the value the module starts with. A live battle's channel (live-channel.ts) mirrors
 * the live block before the wait and hands on the new parts and the close word after it. While a
 * jump opens (opening.ts), a frame is neither counted nor handed on, only its progress is.
 */
export function frameSteps(
  game: () => GameModule,
  buffers: RunBuffers,
  layout: ProgressLayout,
  live?: LiveSide,
): FrameSteps {
  const control = new Int32Array(buffers.control)
  const hides = openingGate(control)
  let frame = 0
  return {
    handOver: (pixels) => {
      const module = game()
      const progress = readProgress(module.HEAPU8, module._IrvWasm_Progress(), layout)
      // A frame out of sight tells its progress alone, for a catch-up that traps.
      if (hides(progress)) {
        writeStatus(control, 0, progress)
        return undefined
      }
      frame++
      const back = backBuffer(control)
      waitUntilUnread(control, back)
      widenFrame(module.HEAPU16, pixels >> 1, frameBuffer(buffers.frames, back), 4)
      publishFrame(control, back)
      writeStatus(control, frame, progress)
      // After the frame: the page that sees the word at 0 finds frame 1 there.
      writeOpening(control, 0)
      live?.beforeTick(module)
      return frame
    },
    goOn: () => {
      const module = game()
      writeKeyInput(module.HEAPU16, heldKeys(control))
      live?.afterTick(module)
    },
  }
}

/** The worker's irvFrame: the steps of a frame with a wait between them that blocks the worker. */
export function blockingFrame(steps: FrameSteps, control: Int32Array): ModuleHooks['irvFrame'] {
  return (pixels) => {
    const frame = steps.handOver(pixels)
    if (frame === undefined) return
    waitForTick(control, frame)
    steps.goOn()
  }
}
