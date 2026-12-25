import { describe, expect, it } from 'vitest'

import { STREAM_OFFSET } from '../src/gen3/stream/format.ts'
import { KEY, KEYS_MASK } from '../src/web/wasm/keys.ts'
import { type LiveLayout } from '../src/web/wasm/live.ts'
import {
  bagKeys,
  closeKeys,
  KEY_TIMING,
  moveKeys,
  type Pick,
  runKeys,
  switchKeys,
} from './wasm-run-choose-keys.ts'
import { HOLD_FRAMES } from '../src/web/live/keys.ts'
import { type ChooseMenu, chooseLimits } from './wasm-run-choose-driver.ts'
import { playChoose } from './wasm-run-choose.ts'
import { readLiveLayouts } from './wasm-run-hook.ts'
import { ChooseError } from './wasm-run-press.ts'
import { fakeModule, playing, SLOT_LAYOUT } from './wasm-run-fake.ts'
import type { GameModule, ModuleHooks } from './wasm-run.ts'

const LAYOUTS = readLiveLayouts()
const INSTRUCTIONS = 0x20

/** A stream's header alone, holding `length` bytes of instructions after it. */
function streamOf(length: number): Uint8Array {
  const bytes = new Uint8Array(INSTRUCTIONS + length)
  const view = new DataView(bytes.buffer)
  view.setUint32(STREAM_OFFSET.instructionsOffset, INSTRUCTIONS, true)
  view.setUint32(STREAM_OFFSET.instructionsLength, length, true)
  return bytes
}

interface FakeMenu {
  /** The keys the fake counts before it answers; the close word answers at once. */
  presses: number
  pick: Pick
}

/** What the fake saw: the frame of each key press, and when each menu opened. */
interface Seen {
  presses: number[]
  opened: number[]
}

/** The fake game's state between frames. */
interface FakeState {
  at: number
  open: boolean
  presses: number
  finished: boolean
}

// One frame of the fake game: menu n opens once the stream holds the first n parts (4 bytes
// each), ends with its pick after its presses or the close word, and the battle finishes once the
// stream holds every part, unless `endless`.
function fakeFrame(game: GameModule, menus: readonly FakeMenu[], state: FakeState) {
  const live = new DataView(game.HEAPU8.buffer, game._IrvWasm_Live())
  const length = heldLength(game.HEAPU8, game)
  const menu = menus[state.at]
  if (menu === undefined) return length >= 4 * (menus.length + 1)
  if (!state.open && length >= 4 * (state.at + 1)) {
    writeLive(live, LAYOUTS.live, { menu: state.at + 1, state: 'open' })
    Object.assign(state, { open: true, presses: 0 })
    return 'opened'
  }
  const closed = live.getUint16(LAYOUTS.live.offsets.close, true) === state.at + 1
  if (state.open && (state.presses >= menu.presses || closed)) {
    writeLive(live, LAYOUTS.live, { menu: state.at + 1, state: 'ended', ...menu.pick })
    Object.assign(state, { open: false, at: state.at + 1 })
  }
  return false
}

function liveGame(menus: readonly FakeMenu[], endless = false) {
  const seen: Seen = { presses: [], opened: [] }
  const state: FakeState = { at: 0, open: false, presses: 0, finished: false }
  let game: GameModule | undefined
  const fake = fakeModule((frame) => {
    const { keys } = fake
    if (keys.at(-1) !== KEYS_MASK && keys.at(-2) === KEYS_MASK) {
      seen.presses.push(frame)
      state.presses++
    }
    const seenNow = game === undefined ? false : fakeFrame(game, menus, state)
    if (seenNow === 'opened') seen.opened.push(frame)
    if (seenNow === true && !endless) state.finished = true
    const progress = state.finished ? { ...playing(9, 9), finished: true } : playing(state.at)
    return { progress, colour: 0 }
  })
  const factory = async (hooks: ModuleHooks) => {
    game = await fake.factory(hooks)
    return game
  }
  return { factory, seen }
}

function heldLength(memory: Uint8Array, game: GameModule | undefined): number {
  if (game === undefined) return 0
  const stream = game._IrvWasm_Slot() + SLOT_LAYOUT.headerSize
  return new DataView(memory.buffer, stream).getUint32(STREAM_OFFSET.instructionsLength, true)
}

interface LiveWrite {
  menu: number
  state: 'open' | 'ended'
  end?: Pick['end']
  slot?: number
  gimmick?: boolean
}

function writeLive(view: DataView, layout: LiveLayout, write: LiveWrite): void {
  const { offsets } = layout
  view.setUint16(offsets.menu, write.menu, true)
  view.setUint8(offsets.end, layout.ends[write.end ?? 'none'])
  view.setUint8(offsets.slot, write.slot ?? 0)
  view.setUint8(offsets.gimmick, write.gimmick === true ? 1 : 0)
  view.setUint8(offsets.state, layout.states[write.state])
}

const PART = new Uint8Array([1, 2, 3, 4])
const menuOf = (keys: ReturnType<typeof moveKeys>, next = PART): ChooseMenu => ({ ...keys, next })
const LIMITS = { frames: 4000, stall: 1000, settle: 10, ended: 100 }

// Scene: three menus. The first picks the move at place 3 with Tera, the second sends in the
// member at row 2 of the list, the third is closed by the page's close word; then the END.
describe('the module run with keys and parts (#192)', () => {
  const menus = [
    moveKeys(3, 'terastallize'),
    switchKeys({ row: 2, slot: 4, fromTurn: true }),
    closeKeys(),
  ]

  it('presses each menu’s keys at their gaps, checks each pick and appends the next part', async () => {
    const { factory, seen } = liveGame(
      menus.map(({ keys, want }) => ({
        // A menu with no key ends by the close word alone.
        presses: keys.filter((press) => 'key' in press).length || Infinity,
        pick: want,
      })),
    )
    const plan = { stream: streamOf(4), menus: menus.map((keys) => menuOf(keys)) }
    const result = await playChoose(factory, plan, LAYOUTS, LIMITS)
    expect(result.picks).toEqual(menus.map(({ want }) => want))
    const first = menus[0]?.keys ?? []
    const opened = seen.opened[0] ?? 0
    const gaps = first.map((_, k) => first.slice(0, k).reduce((sum, { gap }) => sum + gap, 0))
    // A key written after frame f is read by frame f + 1.
    expect(seen.presses.slice(0, first.length)).toEqual(
      gaps.map((gap) => opened + LIMITS.settle + gap + 1),
    )
    expect(seen.opened).toHaveLength(3)
    expect(result.finishedAt).toBeGreaterThan(seen.opened[2] ?? 0)
    expect([...result.frames.keys()]).toEqual(
      expect.arrayContaining(['1-action', '1-moves', '2-list', '3-action', 'final']),
    )
  })

  it('holds a key for the hold time and then lets it go', () => {
    expect(HOLD_FRAMES).toBeLessThan(KEY_TIMING.gap)
    expect(moveKeys(0).keys.map((press) => ('key' in press ? press.key : 'close'))).toEqual([
      'UP',
      'LEFT',
      'A',
      'UP',
      'LEFT',
      'A',
    ])
    expect(bagKeys().want.end).toBe('bag')
    expect(runKeys().keys.filter((press) => 'key' in press && press.key === 'RIGHT')).toHaveLength(
      1,
    )
    expect(KEY.START).toBeGreaterThan(0)
  })

  it('fails by name when the game picks other than the key script', async () => {
    const wrong: Pick = { end: 'move', slot: 2, gimmick: true }
    const { factory } = liveGame([{ presses: menus[0]?.keys.length ?? 0, pick: wrong }])
    const plan = { stream: streamOf(4), menus: [menuOf(moveKeys(3, 'terastallize'))] }
    const run = playChoose(factory, plan, LAYOUTS, LIMITS)
    await expect(run).rejects.toThrow(ChooseError)
    await expect(
      playChoose(liveGame([{ presses: 6, pick: wrong }]).factory, plan, LAYOUTS, LIMITS),
    ).rejects.toThrow(
      'menu 1: the game picked the move at place 2 with START, but the key script picks the move at place 3 with START',
    )
  })

  it('fails when no END comes within the frame limit', async () => {
    const { factory } = liveGame([{ presses: 6, pick: menus[0]?.want ?? bagKeys().want }], true)
    const plan = { stream: streamOf(4), menus: [menuOf(moveKeys(3, 'terastallize'))] }
    await expect(playChoose(factory, plan, LAYOUTS, { ...LIMITS, frames: 600 })).rejects.toThrow(
      'no END within 600 frames, after menu 1',
    )
  })

  // The Ogerpon Tera replay holds 52 menus and reached its END at frame 64,681 (#192).
  it('gives a run its frames by its menus', () => {
    expect(chooseLimits(52).frames).toBeGreaterThan(64_681)
    expect(chooseLimits(6).frames).toBeLessThan(chooseLimits(52).frames)
    expect(chooseLimits(6).stall).toBe(3600)
  })

  it('ends a game that plays nothing for the stall’s frames, by name', async () => {
    const { factory } = liveGame([{ presses: 6, pick: menus[0]?.want ?? bagKeys().want }], true)
    const plan = { stream: streamOf(4), menus: [menuOf(moveKeys(3, 'terastallize'))] }
    await expect(playChoose(factory, plan, LAYOUTS, { ...LIMITS, stall: 300 })).rejects.toThrow(
      'a stall: the game played nothing for 300 frames',
    )
  })

  it('takes no menu that stands open for a stall', async () => {
    const slow = { ...moveKeys(3, 'terastallize'), keys: [{ key: 'A', gap: 400 } as const] }
    const { factory } = liveGame([{ presses: 1, pick: slow.want }])
    const plan = { stream: streamOf(4), menus: [menuOf(slow)] }
    const limits = { ...LIMITS, stall: 100, settle: 200 }
    await expect(playChoose(factory, plan, LAYOUTS, limits)).resolves.toBeDefined()
  })
})
