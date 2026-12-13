import type { Page } from '@playwright/test'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Picks from './gen5-live-practice-picks'
import { type OpenMenu, pickIn, type PracticeCtx, waitMenu } from './gen5-live-practice-steps'

/** What the fakes record: the run's lines and each act on the Gen 5 page. */
const state = vi.hoisted(() => ({
  lines: [] as string[],
  acts: [] as string[],
  frame: 0,
  still: false,
}))

vi.mock('./gen5-page.ts', () => ({
  log: (line: string) => state.lines.push(line),
  logSave: () => Promise.resolve(),
}))
vi.mock('./gen5-requests.ts', () => ({ logStorage: () => Promise.resolve(true) }))
vi.mock('./gen5-moment-follow.ts', () => ({
  hook: () => ({ runReport: () => Promise.resolve({ status: 'running', step: 0 }) }),
}))
// The game never hands out a choice: every look plays a whole answer's frames.
vi.mock('./gen5-live-page.ts', () => ({
  livePage: () => ({
    progress: () => Promise.resolve({ phase: 'waiting' }),
    choices: () => Promise.resolve([]),
    frames: () => Promise.resolve((state.frame += 1000)),
  }),
  partyCheck: () => Promise.resolve({ line: '', ok: true }),
  pressKeys: (_page: unknown, keys: string[]) => {
    state.acts.push(`keys ${keys.join(' ')}`)
    return Promise.resolve()
  },
  shot: () => Promise.resolve(),
  waitFrames: () => Promise.resolve(),
}))
vi.mock('./gen5-live-practice-touch.ts', () => ({
  pageTouch: () => Promise.resolve(undefined),
  pressLine: () => 'the page holds no canvas count',
}))
vi.mock('./gen5-live-practice-controls.ts', () => ({
  recoverControls: (_page: unknown, why: string) => {
    state.acts.push(`controls at ${why}`)
    return Promise.resolve()
  },
  stallWatch: () => ({
    look: (frame: number) => {
      state.acts.push(`look ${String(frame)}`)
      return state.still
        ? Promise.reject(new Error('the emulator played no frame'))
        : Promise.resolve()
    },
  }),
  tapPick: (_page: unknown, taps: { name: string }[]) => {
    state.acts.push(`taps ${taps.map(({ name }) => name).join(' ')}`)
    return Promise.resolve(taps.map(({ name }) => `${name} on canvas.ejs_canvas`))
  },
}))

const page = {
  locator: () => ({ first: () => ({ evaluate: () => Promise.resolve() }) }),
} as unknown as Page

function fakeCtx(): PracticeCtx {
  return {
    p: page,
    touch: true,
    taps: 0,
    keys: 0,
    menus: 1,
    deadline: Date.now() + 60_000,
    misses: [],
    seen: new Set<string>(),
  } as unknown as PracticeCtx
}

const open = { menu: 'fainted', rqid: 30, name: 't11-fainted-r30' } as unknown as OpenMenu
const option = {
  choice: 'switch 6',
  game: { kind: 'switch', place: 5 },
} as unknown as Picks.Option

beforeEach(() => {
  state.lines = []
  state.acts = []
  state.frame = 0
  state.still = false
})

// Scene (H4 of #196): a tap went astray, and neither the taps nor the second input gave the
// game's choice; a party list asks again by taps after a B, as a key chain from an open page
// starts from an unknown place (#199). The run stops at once with the reason instead of asking the same menu again
// until its ten minutes ran out.
describe('pickIn with no choice', () => {
  it('looks at the emulator before the input and before the keys once more, then stops', async () => {
    const ctx = fakeCtx()
    await expect(pickIn(ctx, open, option)).rejects.toThrow(
      't11-fainted-r30: the game took no choice by taps nor by keys; expected switch 6|30',
    )
    expect(state.acts.filter((act) => !act.startsWith('look'))).toEqual([
      'controls at t11-fainted-r30',
      'taps slot6 SHIFT',
      'controls at t11-fainted-r30, keys once more',
      'keys B B B',
      'taps slot6 SHIFT',
    ])
    expect(ctx.misses).toEqual([
      't11-fainted-r30: no choice after the taps slot6 on canvas.ejs_canvas, SHIFT on canvas.ejs_canvas; the page holds no canvas count; keys once more',
    ])
  })
})

// Scene: the emulator stands paused between two menus. The wait for the next menu hands each
// look's frame to the stall watch, whose reason ends the wait at once.
describe('waitMenu with a still emulator', () => {
  it('stops with the reason of the stall watch', async () => {
    state.still = true
    // Past its deadline, the wait without the watch would end on its own reason: no menu.
    const module = { storedMessages: () => [], PracticeBattle: { ready: () => undefined } }
    const ctx = {
      ...fakeCtx(),
      deadline: Date.now() - 1,
      module,
      tabs: {},
    } as unknown as PracticeCtx
    await expect(waitMenu(ctx)).rejects.toThrow('the emulator played no frame')
    expect(state.acts).toEqual(['look 1000'])
  })
})
