import type { Page } from '@playwright/test'
import type * as LivePage from './gen5-live-page.ts'
import type { GamePage } from './gen5-live-page.ts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clearControls,
  coveredMiss,
  playedOnLine,
  takeBarMisses,
  waitFrames,
  tapPick,
} from './gen5-live-controls'

/** The fake page's state: the emulator's frame, its controls, the run's lines and the presses. */
const state = vi.hoisted(() => ({
  frame: 0,
  lines: [] as string[],
  downs: [] as string[],
}))

vi.mock('./gen5-page.ts', () => ({ log: (line: string) => state.lines.push(line) }))
vi.mock('./gen5-live-keys.ts', () => ({
  pointOf: (_page: unknown, tap: { x: number; y: number }) =>
    Promise.resolve({ x: tap.x * 100, y: tap.y * 100 }),
}))

/** EmulatorJS's player as the run meets it: the bar over the lower screen's middle, shown by a
 * move near the bottom of the window or a click, and the play button that pauses the game. */
interface FakeEmulator {
  started: boolean
  paused: boolean
  barShown: boolean
  /** The bar does not close (a close that fails). */
  barStays?: boolean
  /** The play does nothing (an emulator that stays still). */
  stuck?: boolean
}
let emulator: FakeEmulator

/** Frames the fake plays between two looks of a wait: a wait of 150 frames ends in one look, so a
 * spec costs no seconds of the run's 100 ms look interval. */
const FRAME_STEP = 200

const canvas = { tagName: 'CANVAS', className: 'ejs_canvas', closest: () => ({}) }
const button = { tagName: 'BUTTON', className: 'ejs_menu_button', closest: () => null }
/** The bar covers the points below y 50. */
const underBar = (y: number) => emulator.barShown && y >= 50

function stubPage(): void {
  vi.stubGlobal('EJS_emulator', {
    get started() {
      return emulator.started
    },
    get paused() {
      return emulator.paused
    },
    play: () => {
      if (emulator.stuck !== true) emulator.paused = false
    },
    isPopupOpen: () => false,
    menu: {
      close: () => {
        if (emulator.barStays !== true) emulator.barShown = false
      },
    },
    elements: {
      menu: { classList: { contains: () => !emulator.barShown } },
      contextmenu: { style: { display: 'none' } },
    },
  })
  vi.stubGlobal('document', {
    elementFromPoint: (_x: number, y: number) => (underBar(y) ? button : canvas),
  })
}

/** A page whose frames run unless the emulator is paused; its mouse shows the bar on a move to
 * the lower part, as EmulatorJS's own listener does, and records what each press met. */
function fakePage(): Page {
  let at = { x: 0, y: 0 }
  return {
    evaluate: (fn: (arg: unknown) => unknown, arg: unknown) => {
      if (String(fn).includes('gen5')) {
        if (!emulator.paused) state.frame += FRAME_STEP
        return Promise.resolve(state.frame)
      }
      return Promise.resolve(fn(arg))
    },
    mouse: {
      move: (x: number, y: number) => {
        at = { x, y }
        if (y >= 50) emulator.barShown = true
        return Promise.resolve()
      },
      down: () => {
        state.downs.push(underBar(at.y) ? 'bar' : 'canvas')
        // The bar's play button pauses the game, as the stray press of H4 did.
        if (underBar(at.y)) emulator.paused = true
        return Promise.resolve()
      },
      up: () => Promise.resolve(),
    },
  } as unknown as Page
}

vi.mock('./gen5-live-page.ts', async (original) => ({
  ...(await original<typeof LivePage>()),
  livePage: (page: Page) => ({
    frames: () => page.evaluate(() => (globalThis as unknown as { gen5: unknown }).gen5),
  }),
}))

beforeEach(() => {
  state.frame = 0
  state.lines = []
  state.downs = []
  takeBarMisses()
  emulator = { started: true, paused: false, barShown: false }
  stubPage()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const SLOT6 = { name: 'slot6', x: 0.74, y: 0.61 }
const SHIFT = { name: 'SHIFT', x: 0.5, y: 0.5 }

// Scene (H4 of #196): the move to a tap in the lower screen shows EmulatorJS's control bar, which
// lies over the canvas; a press that meets the bar's play button pauses the game.
describe('a tap with the control bar in the way', () => {
  it('closes the bar after the move, so the press meets the canvas', async () => {
    const { hits } = await tapPick(fakePage(), [SLOT6, SHIFT])
    expect(state.downs).toEqual(['canvas', 'canvas'])
    expect(emulator.paused).toBe(false)
    expect(hits).toEqual([
      "slot6 on canvas.ejs_canvas after closing EmulatorJS's control bar",
      "SHIFT on canvas.ejs_canvas after closing EmulatorJS's control bar",
    ])
    // Live play keeps the bar away (#230): one that shows after a move is a miss of the run.
    expect(takeBarMisses()).toEqual([
      "slot6: EmulatorJS's control bar showed",
      "SHIFT: EmulatorJS's control bar showed",
    ])
    expect(takeBarMisses()).toEqual([])
  })

  // Scene: the click shows the bar, after the run's look at the move.
  it('counts a bar that shows after the last press', async () => {
    const page = fakePage()
    const up = page.mouse.up.bind(page.mouse)
    page.mouse.up = () => {
      emulator.barShown = true
      return up()
    }
    emulator.barShown = false
    const moved = page.mouse.move.bind(page.mouse)
    page.mouse.move = async (x, y) => {
      await moved(x, y)
      emulator.barShown = false
    }
    await tapPick(page, [SHIFT])
    expect(takeBarMisses()).toEqual(["after SHIFT: EmulatorJS's control bar showed"])
  })

  // Scene: the simulated single takes a frame of the move screen after the first tap's screen.
  it('runs the opened hook once, after the first tap of several', async () => {
    const seen: number[] = []
    await tapPick(fakePage(), [SLOT6, SHIFT], () => {
      seen.push(state.downs.length)
      return Promise.resolve()
    })
    expect(seen).toEqual([1])
    seen.length = 0
    await tapPick(fakePage(), [SHIFT], () => {
      seen.push(1)
      return Promise.resolve()
    })
    expect(seen).toEqual([])
  })

  it('presses nothing while the bar still covers the point, and says so', async () => {
    emulator.barStays = true
    const { hits, covered } = await tapPick(fakePage(), [SLOT6, SHIFT])
    expect(state.downs).toEqual([])
    expect(hits).toEqual(['slot6 not pressed: button.ejs_menu_button lies over the canvas'])
    expect(covered).toBe('button.ejs_menu_button')
  })

  // Scene: the window ends above the game's foot, where RUN stands (#230).
  it('presses nothing outside the window, and says so', async () => {
    vi.stubGlobal('document', { elementFromPoint: () => null })
    const { hits, covered } = await tapPick(fakePage(), [SHIFT])
    expect(state.downs).toEqual([])
    expect(hits).toEqual(['SHIFT not pressed: its point lies outside the window'])
    expect(coveredMiss('t2', covered ?? '')).toBe(
      't2: a tap was not pressed, its point lies outside the window; keys once more',
    )
  })
})

// Scene (#247): the game stands in a frame in Showdown's battle room, 40 px from the window's top.
// The mouse counts in the window, the frame's page from its own corner.
describe('a tap on a game in a frame', () => {
  const framed = (inside: NonNullable<GamePage['inside']>): GamePage =>
    Object.assign(fakePage(), { inside })

  it('looks at the point as the frame counts it', async () => {
    const looked: number[][] = []
    vi.stubGlobal('document', {
      elementFromPoint: (x: number, y: number) => {
        looked.push([x, y])
        return canvas
      },
    })
    await tapPick(
      framed(({ x, y }) => Promise.resolve({ x, y: y - 40 })),
      [SHIFT],
    )
    expect(looked).toEqual([[50, 10]])
    expect(state.downs).toEqual(['canvas'])
  })

  it('presses nothing while the page around the frame covers it', async () => {
    const { hits, covered } = await tapPick(
      framed(() => Promise.resolve('div.ps-popup')),
      [SHIFT],
    )
    expect(state.downs).toEqual([])
    expect(covered).toBe('div.ps-popup')
    expect(hits).toEqual(['SHIFT not pressed: div.ps-popup lies over the canvas'])
  })
})

// Scene: the emulator stands paused with its menu open; the run's frame waits notice it.
describe('a paused emulator', () => {
  it('plays on, and logs the reason', async () => {
    const before = playedOnLine()
    emulator.paused = true
    emulator.barShown = true
    await waitFrames(fakePage(), 10, 50)
    expect(playedOnLine()).not.toBe(before)
    expect(playedOnLine()).toMatch(/^played on after a still emulator: [1-9]\d*$/)
    expect(state.lines).toHaveLength(1)
    expect(state.lines[0]).toMatch(
      /^EmulatorJS: the emulator was paused, its control bar shown; played on and closed the bar \(no frame for 0\.\d s\)$/,
    )
  })

  it('stops the wait at once with the reason when it stays still', async () => {
    emulator.paused = true
    emulator.stuck = true
    await expect(waitFrames(fakePage(), 10, 50)).rejects.toThrow(
      /^the emulator played no frame for 0\.\d s after it was played on: the emulator was paused$/,
    )
  })

  it('names nothing when the emulator runs with its controls closed', async () => {
    expect(await clearControls(fakePage())).toEqual([])
  })
})
