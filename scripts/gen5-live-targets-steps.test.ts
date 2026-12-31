import type { Page } from '@playwright/test'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Controls from './gen5-live-controls.ts'
import type * as LivePage from './gen5-live-page.ts'
import type { BaseCtx } from './gen5-live-steps'
import { popupRound, tapRun } from './gen5-live-targets-steps'

// Scene: at a double's first screen the run taps RUN, frames the line the game refuses it with, and
// frames the menu that opens again by itself (#230). The frames are stand-ins: `changedBelow` is
// told what differs.
const state = vi.hoisted(() => ({
  pressed: [] as string[],
  shots: [] as string[],
  choices: 0,
  step: 4,
  answersTap: false,
  changed: [] as number[],
  covered: undefined as string | undefined,
  fault: undefined as string | undefined,
  filmed: [] as string[],
}))

vi.mock('./gen5-live-transform-film.ts', () => ({
  film: (_: unknown, name: string) => {
    state.filmed.push(name)
    return Promise.resolve([`${name}-001`])
  },
}))
vi.mock('./gen5-live-popup.ts', () => ({ popupFault: () => state.fault }))

vi.mock('node:fs', () => ({ existsSync: () => true, readFileSync: (path: string) => path }))
vi.mock('./png-colours.ts', () => ({ changedBelow: () => state.changed.shift() }))
vi.mock('./gen5-page.ts', () => ({ log: () => undefined }))
vi.mock('./gen5-live-controls.ts', async (original) => ({
  ...(await original<typeof Controls>()),
  waitFrames: () => Promise.resolve(),
  showLower: () => {
    state.pressed.push('lower screen in view')
    return Promise.resolve()
  },
  pressKeys: (_: Page, keys: string[]) => {
    state.pressed.push(...keys)
    return Promise.resolve()
  },
  tapPick: (_: Page, taps: { name: string }[]) => {
    state.pressed.push(...taps.map(({ name }) => name))
    if (state.answersTap) state.step += 1
    return Promise.resolve({ hits: [], covered: state.covered })
  },
}))
vi.mock('./gen5-moment-follow.ts', () => ({
  hook: () => ({ runReport: () => Promise.resolve({ step: state.step }) }),
}))
vi.mock('./gen5-live-page.ts', async (original) => ({
  ...(await original<typeof LivePage>()),
  shot: (_: Page, __: string, name: string) => {
    state.shots.push(name)
    return Promise.resolve()
  },
  livePage: () => ({ choices: () => Promise.resolve(Array.from({ length: state.choices })) }),
}))

const context = () =>
  ({
    page: {},
    frames: 'frames',
    seen: new Set<string>(),
    misses: [],
    taps: 0,
  }) as unknown as BaseCtx

beforeEach(() => {
  Object.assign(state, {
    pressed: [],
    shots: [],
    step: 4,
    answersTap: false,
    changed: [0.1, 0.8, 0.3, 0],
    covered: undefined,
    fault: undefined,
    filmed: [],
  })
})

describe('tapRun', () => {
  it('taps RUN, presses nothing and meets the scene', async () => {
    const ctx = context()
    await tapRun(ctx, 't2')
    // RUN stands at the game's foot, below the window's edge until the page scrolls.
    expect(state.pressed).toEqual(['lower screen in view', 'RUN'])
    expect(state.shots).toEqual([
      't2-run-before',
      't2-run-said-1',
      't2-run-said-2',
      't2-run-said-3',
      't2-run-after',
    ])
    expect([...ctx.seen]).toEqual(['runRefused'])
    expect(ctx.misses).toEqual([])
  })

  it('misses by name where the client answered the tap', async () => {
    state.answersTap = true
    const ctx = context()
    await tapRun(ctx, 't2')
    expect(ctx.seen.size).toBe(0)
    expect(ctx.misses).toEqual(['t2: runRefused: the client answered RUN with an action'])
  })

  it('misses by name where the tap did not reach RUN', async () => {
    Object.assign(state, { covered: 'nothing', changed: [0.02, 0.02, 0.02, 0] })
    const ctx = context()
    await tapRun(ctx, 't2')
    expect(ctx.misses).toEqual([
      't2: runRefused: the tap did not reach RUN: its point lies outside the window',
    ])
  })

  it('misses by name where the menu stayed', async () => {
    state.changed = [0, 0, 0, 0]
    const ctx = context()
    await tapRun(ctx, 't2')
    expect(ctx.misses[0]).toContain('t2: runRefused: the menu stayed')
  })
})

describe('popupRound', () => {
  const run = { game: { live: { p1: { request: { rqid: 8 } } } } }

  it('meets the scene where the film shows the pop-up with its ability', async () => {
    const ctx = { ...context(), run } as unknown as BaseCtx
    await popupRound(ctx, 'secondPopup', 't7')
    expect(state.filmed).toEqual(['popup-t7'])
    expect([...ctx.seen]).toEqual(['secondPopup'])
  })

  it('misses by name where the film does not', async () => {
    state.fault = 'no frame shows the pop-up'
    const ctx = { ...context(), run } as unknown as BaseCtx
    await popupRound(ctx, 'secondPopup', 't7')
    expect(ctx.seen.size).toBe(0)
    expect(ctx.misses).toEqual(['t7: secondPopup: no frame shows the pop-up'])
  })
})
