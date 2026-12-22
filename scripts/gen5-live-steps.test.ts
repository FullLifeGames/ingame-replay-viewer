import type { Page } from '@playwright/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Controls from './gen5-live-controls.ts'
import type * as LivePage from './gen5-live-page.ts'
import { closeAct, type BaseCtx, waitMenu } from './gen5-live-steps'
import { choiceAfter } from './gen5-live-waits'

interface Progress {
  phase: string
  rqid?: number
}

// The simulated runs wait on the game's frames as the practice run does (#199): a game that
// EmulatorJS's own controls paused stood still at its first menu by touch on 13 December 2026.
const state = vi.hoisted(() => {
  const progress: Progress = { phase: 'waiting' }
  return {
    frame: 0,
    paused: true,
    stuck: false,
    lines: [] as string[],
    progress,
  }
})

vi.mock('./gen5-page.ts', () => ({ log: (line: string) => state.lines.push(line) }))
vi.mock('./gen5-live-controls.ts', async (original) => {
  const controls = await original<typeof Controls>()
  return { ...controls, stallWatch: (page: Page) => controls.stallWatch(page, 50) }
})
vi.mock('./gen5-live-page.ts', async (original) => ({
  ...(await original<typeof LivePage>()),
  livePage: () => ({
    choices: () => Promise.resolve([]),
    progress: () => Promise.resolve(state.progress),
    receive: () => Promise.resolve(),
    frames: () => {
      if (!state.paused) state.frame += 100
      return Promise.resolve(state.frame)
    },
  }),
}))

const page = {
  evaluate: (fn: (arg: unknown) => unknown, arg: unknown) => Promise.resolve(fn(arg)),
} as unknown as Page
const ctx = {
  page,
  fed: 0,
  deadline: Date.now() + 60_000,
  misses: [] as string[],
  seen: new Set<string>(),
  module: { LIVE_ROOM: 'room' },
  run: { send: () => true, game: { live: { p1: { request: { rqid: 3 } } }, messages: { p1: [] } } },
} as unknown as BaseCtx

beforeEach(() => {
  state.frame = 0
  state.paused = true
  state.stuck = false
  state.progress = { phase: 'waiting' }
  state.lines = []
  vi.stubGlobal('EJS_emulator', {
    started: true,
    get paused() {
      return state.paused
    },
    play: () => {
      if (!state.stuck) state.paused = false
    },
    isPopupOpen: () => false,
    menu: { close: () => undefined },
    elements: {
      menu: { classList: { contains: () => true } },
      contextmenu: { style: { display: 'none' } },
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// Scene: a stray tap paused the emulator while the run waits for the page's choice.
describe('the simulated run’s wait for the page’s choice', () => {
  it('plays a paused game on once, says why, and then gives no choice by the frames', async () => {
    expect(await choiceAfter(page, 0)).toBeUndefined()
    expect(state.lines).toHaveLength(1)
    expect(state.lines[0]).toMatch(/^EmulatorJS: the emulator was paused; played on \(no frame for/)
  }, 5000)

  it('stops with the reason when the frames stay still after it played on', async () => {
    state.stuck = true
    await expect(choiceAfter(page, 0)).rejects.toThrow(
      /^the emulator played no frame for \d\.\d s after it was played on: the emulator was paused$/,
    )
  }, 5000)
})

// Scene: the emulator stands paused while the run waits for the page's menu, or for the page to
// leave the one it closed. Each loop hands its frame to the stall watch.
describe('the simulated run’s waits for the page’s menu', () => {
  it('waitMenu stops with the reason when the frames stay still', async () => {
    state.stuck = true
    await expect(waitMenu(ctx, 3)).rejects.toThrow(/^the emulator played no frame for/)
  }, 5000)

  it('leftMenu, in closeAct, stops with the reason when the frames stay still', async () => {
    state.stuck = true
    state.progress = { phase: 'menu', rqid: 3 }
    const act = { option: { choice: 'move 1' } }
    await expect(closeAct(ctx, act, 't1')).rejects.toThrow(/^the emulator played no frame for/)
  }, 5000)
})
