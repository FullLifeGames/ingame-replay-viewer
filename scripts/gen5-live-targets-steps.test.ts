import type { Page } from '@playwright/test'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as LivePage from './gen5-live-page.ts'
import type { BaseCtx } from './gen5-live-steps'
import { askRun } from './gen5-live-targets-steps'

// Scene: at a double's first screen the run taps RUN, frames the question, presses B and frames the
// menu again (#230). The frames are stand-ins: `changedBelow` is told what differs.
const state = vi.hoisted(() => ({
  pressed: [] as string[],
  shots: [] as string[],
  choices: 0,
  step: 4,
  answersTap: false,
  changed: [] as number[],
}))

vi.mock('node:fs', () => ({ existsSync: () => true, readFileSync: (path: string) => path }))
vi.mock('./png-colours.ts', () => ({ changedBelow: () => state.changed.shift() }))
vi.mock('./gen5-page.ts', () => ({ log: () => undefined }))
vi.mock('./gen5-live-controls.ts', () => ({
  waitFrames: () => Promise.resolve(),
  pressKeys: (_: Page, keys: string[]) => {
    state.pressed.push(...keys)
    return Promise.resolve()
  },
  tapPick: (_: Page, taps: { name: string }[]) => {
    state.pressed.push(...taps.map(({ name }) => name))
    if (state.answersTap) state.step += 1
    return Promise.resolve({ hits: [] })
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
  Object.assign(state, { pressed: [], shots: [], step: 4, answersTap: false, changed: [0.8, 0] })
})

describe('askRun', () => {
  it('taps RUN, declines with B and meets the scene', async () => {
    const ctx = context()
    await askRun(ctx, 't2')
    expect(state.pressed).toEqual(['RUN', 'B'])
    expect(state.shots).toEqual(['t2-run-before', 't2-run-question', 't2-run-declined'])
    expect([...ctx.seen]).toEqual(['runQuestion'])
    expect(ctx.misses).toEqual([])
  })

  it('misses by name where the client answered the tap', async () => {
    state.answersTap = true
    const ctx = context()
    await askRun(ctx, 't2')
    expect(ctx.seen.size).toBe(0)
    expect(ctx.misses).toEqual(['t2: runQuestion: the client answered RUN with no question'])
  })

  it('misses by name where no question opened', async () => {
    state.changed = [0, 0]
    const ctx = context()
    await askRun(ctx, 't2')
    expect(ctx.misses[0]).toContain('t2: runQuestion: no question opened')
  })
})
