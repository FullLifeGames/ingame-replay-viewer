// What the spec of a run on the page's own thread starts from (own-thread.test.ts): a WebAssembly
// module whose AgbMain hands over a frame for ever, and a glue that gives it the game's memory.
import { STREAM_OFFSET } from '../../gen3/stream/format'
import type { SlotDescription } from '../../patch/slot'
import { FRAME_BYTES } from './frame'
import type { GameModule, ModuleHooks } from './game'
import type { GameStart, ModuleFactory } from './game-run'
import { MIXER_RATE, type RunBuffers } from './protocol'
import { FRAME_IMPORT } from './suspending'

const SLOT = 0x1000
const PROGRESS = 0x3000
const LIVE = 0x3800
const PIXELS = 0x4000
const MAGIC = 'IRV_SLOT'
const HEADER = 0x20
const INSTRUCTIONS = 0x10

const SLOT_DESCRIPTION: SlotDescription = {
  slotVersion: 1,
  magic: MAGIC,
  offset: 0x3000,
  size: 0x100,
  headerSize: HEADER,
  lengthOffset: 0x3010,
  streamOffset: 0x3000 + HEADER,
  capacity: 0x100 - HEADER,
  romSha1: '0'.repeat(40),
  romSize: 0x2000000,
}

export type FakeGame = GameModule

/** The instructions the stream holds at the start. */
export const HELD = [1, 2, 3]

function stream(): Uint8Array {
  const bytes = new Uint8Array(INSTRUCTIONS + HELD.length)
  const view = new DataView(bytes.buffer)
  view.setUint32(STREAM_OFFSET.instructionsOffset, INSTRUCTIONS, true)
  view.setUint32(STREAM_OFFSET.instructionsLength, HELD.length, true)
  bytes.set(HELD, INSTRUCTIONS)
  return bytes
}

/** The instructions the stream in the game's slot holds now. */
export function heldInstructions(game: FakeGame): number[] {
  const at = SLOT + HEADER
  const view = new DataView(game.HEAPU8.buffer, at)
  const length = view.getUint32(STREAM_OFFSET.instructionsLength, true)
  return [...game.HEAPU8.subarray(at + INSTRUCTIONS, at + INSTRUCTIONS + length)]
}

const named = (name: string) => [name.length, ...new TextEncoder().encode(name)]
const section = (id: number, body: readonly number[]) => [id, body.length, ...body]

/** A module whose AgbMain calls the frame import `name` with PIXELS in a loop without an end. */
function loopModule(name: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from([
    ...[0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00],
    // Two types: (i32) -> () and () -> ().
    ...section(1, [2, 0x60, 1, 0x7f, 0, 0x60, 0, 0]),
    ...section(2, [1, ...named('env'), ...named(name), 0, 0]),
    ...section(3, [1, 1]),
    ...section(7, [1, ...named('AgbMain'), 0, 1]),
    // loop; i32.const 0x4000; call 0; br 0; end; end
    ...section(10, [1, 13, 0, 0x03, 0x40, 0x41, 0x80, 0x80, 0x01, 0x10, 0, 0x0c, 0, 0x0b, 0x0b]),
  ])
}

interface Does {
  /** Called as the page reads a frame's progress. */
  readonly frame?: (frame: number, game: FakeGame) => void
  /** The name of the module's frame import, the game's own when left out. */
  readonly import?: string
}

function fakeGame(does: Does, hooks: Pick<ModuleHooks, 'irvAudio'>): FakeGame {
  const memory = new Uint8Array(PIXELS + FRAME_BYTES)
  memory.set(new TextEncoder().encode(MAGIC), SLOT)
  const view = new DataView(memory.buffer, SLOT)
  view.setUint16(0x08, SLOT_DESCRIPTION.slotVersion, true)
  view.setUint16(0x0a, SLOT_DESCRIPTION.headerSize, true)
  view.setUint32(0x0c, SLOT_DESCRIPTION.size, true)
  let frame = 0
  const game: FakeGame = {
    HEAPU8: memory,
    HEAPU16: new Uint16Array(memory.buffer),
    _AgbMain: () => {
      throw new Error('the run called AgbMain without a promise')
    },
    _IrvWasm_Slot: () => SLOT,
    _IrvWasm_Progress: () => {
      // Each frame has its sound, as in the game: four samples, here of its pixels.
      hooks.irvAudio(PIXELS, 4, MIXER_RATE)
      frame++
      does.frame?.(frame, game)
      return PROGRESS
    },
    _IrvWasm_Live: () => LIVE,
    _IrvWasm_PartyValue: () => 0,
    _IrvWasm_SlotAt: () => 0,
    _IrvWasm_Outcome: () => 0,
  }
  game.HEAPU16.fill(31, PIXELS >> 1, (PIXELS >> 1) + 240 * 160)
  return game
}

/** The start of a run over `buffers`, its glue and the games it made. */
export function fakePlace(buffers: RunBuffers, does: Does) {
  const games: FakeGame[] = []
  const load = (): Promise<ModuleFactory> =>
    Promise.resolve((hooks) => {
      const game = fakeGame(does, hooks)
      games.push(game)
      return new Promise((ready) => {
        const irvFrame = (pixels: number) => {
          hooks.irvFrame(pixels)
        }
        const imports = { env: { [does.import ?? FRAME_IMPORT]: irvFrame } }
        hooks.instantiateWasm(imports, () => {
          ready(game)
        })
      })
    })
  const start: GameStart = {
    module: new WebAssembly.Module(loopModule(does.import ?? FRAME_IMPORT)),
    glueUrl: 'spec:glue',
    stream: stream(),
    slot: SLOT_DESCRIPTION,
    buffers,
  }
  return { start, load, games }
}
