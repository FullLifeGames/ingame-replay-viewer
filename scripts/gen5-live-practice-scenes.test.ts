import type { Page } from '@playwright/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SAID } from '../src/web/practice/live-said'
import type { ShowdownTab } from './gen5-live-practice-driver'
import type { PracticeScene } from './gen5-live-practice-picks'
import { playMenu } from './gen5-live-practice-scenes'
import type { OpenMenu, PracticeCtx } from './gen5-live-practice-steps'

/** What the fakes share: the page's line, its progress and the calls of every act. */
const state = vi.hoisted(() => ({ line: '', calls: [] as string[], stored: 0 }))

// The Gen 5 page's side is faked: the scenes' acts on the Showdown tab are what the spec records.
vi.mock('./gen5-live-practice-steps.ts', () => ({
  linkLine: () => Promise.resolve(state.line),
  pageShot: () => Promise.resolve(),
  // The real pick reads and clears the context's flag for touch, as this one does.
  pickIn: (ctx: { touch?: boolean }) => {
    state.calls.push(ctx.touch === true ? 'pickIn touch' : 'pickIn')
    ctx.touch = false
    return Promise.resolve()
  },
  stored: () => undefined,
}))
vi.mock('./gen5-live-waits.ts', () => ({
  leftMenu: () => Promise.resolve(true),
  miss: (ctx: { misses: string[] }, what: string) => ctx.misses.push(what),
  // A wait moves the faked clock on, so a scene's wall-time limits pass at once.
  pause: (ms: number) => {
    vi.setSystemTime(Date.now() + ms)
    return Promise.resolve()
  },
}))
vi.mock('./gen5-live-page.ts', () => ({
  livePage: () => ({
    progress: () => Promise.resolve({ phase: 'menu', rqid: 7 }),
    choices: () => Promise.resolve([]),
  }),
  shot: () => Promise.resolve(),
}))
vi.mock('./gen5-live-controls.ts', () => ({ waitFrames: () => Promise.resolve() }))
vi.mock('./gen5-page.ts', () => ({ log: () => undefined }))
vi.mock('./gen5-live-practice-touch.ts', () => ({
  readyForTouch: () => {
    state.calls.push('ready')
    return Promise.resolve()
  },
}))
// The stand-in's own functions: a scene that still calls one shows up in the calls.
vi.mock('./gen5-live-practice-tabs.ts', () => {
  const called = (name: string) => () => {
    state.calls.push(`stand-in ${name}`)
    return Promise.resolve('')
  }
  return {
    closeTab: called('closeTab'),
    crashTab: called('crashTab'),
    nameOf: called('nameOf'),
    ownChoice: called('ownChoice'),
    reloadTab: called('reloadTab'),
    reopenTab: called('reopenTab'),
    standInTab: called('standInTab'),
  }
})

const shown = {} as Page
const reopened = {} as Page

/** A driver that records each act and sets the page's line as the real tab's act would. */
const driver: ShowdownTab = {
  kind: 'old',
  findBattle: () => Promise.reject(new Error('no scene finds a battle')),
  reload: (_tabs, s) => {
    state.calls.push(`reload ${s === shown ? 'shown' : 'other'}`)
    return Promise.resolve()
  },
  close: () => {
    state.calls.push('close')
    state.line = SAID.closed
    return Promise.resolve()
  },
  crash: () => {
    state.calls.push('crash')
    state.line = SAID.noAnswer
    return Promise.resolve(true)
  },
  reopen: (_tabs, room, name) => {
    state.calls.push(`reopen ${room} ${name}`)
    state.line = SAID.lost
    return Promise.resolve(reopened)
  },
  ownChoice: (_s, room, choice) => {
    state.calls.push(`ownChoice ${room} ${choice}`)
    return Promise.resolve()
  },
  name: () => {
    state.calls.push('name')
    return Promise.resolve('practiceplayer')
  },
  frame: () => Promise.resolve(),
}

/** A context at a turn's menu where `scene` is due. */
function ctxFor(scene: PracticeScene) {
  const module = {
    sceneDue: () => scene,
    practicePick: () => ({ choice: 'move 1', game: { kind: 'move' } }),
    storedMessages: () => [String((state.stored += 1))],
  }
  const ctx = {
    tabs: { store: new Map() },
    s: shown,
    p: {} as Page,
    showdown: driver,
    room: 'battle-gen5ou-1',
    module,
    seen: new Set<string>(),
    played: new Set<PracticeScene>(),
    misses: [] as string[],
    frames: '/frames',
  }
  return ctx as unknown as PracticeCtx
}

const OPEN = { request: {}, rqid: 7, menu: 'turn', name: 't3-turn-r7' } as unknown as OpenMenu

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  state.line = ''
  state.calls = []
})
afterEach(() => {
  vi.useRealTimers()
})

// Scene: at its turn the run reloads, closes, crashes or answers in the Showdown tab, whichever
// client it plays; each act goes through the tab's driver.
describe('playMenu with a driver', () => {
  it('reloads the tab through the driver', async () => {
    const ctx = ctxFor('reload')
    await playMenu(ctx, OPEN)
    expect(state.calls).toEqual(['reload shown', 'pickIn'])
    expect(ctx.seen.has('reload')).toBe(true)
    expect(ctx.misses).toEqual([])
  })

  it('closes the tab and opens the battle’s address again through the driver', async () => {
    const ctx = ctxFor('closed')
    await playMenu(ctx, OPEN)
    expect(state.calls).toEqual([
      'name',
      'close',
      'pickIn',
      'reopen battle-gen5ou-1 practiceplayer',
      'name',
      'pickIn',
    ])
    expect([...ctx.seen]).toEqual(['closed', 'lost-closed'])
    expect(ctx.s).toBe(reopened)
    expect(ctx.misses).toEqual([])
  })

  // R48: the crash's first pick goes by touch, after the wait for the page to take it.
  it('crashes the tab, waits for the page, picks by touch and opens the address again', async () => {
    const ctx = ctxFor('crashed')
    await playMenu(ctx, OPEN)
    expect(state.calls).toEqual([
      'name',
      'crash',
      'ready',
      'pickIn touch',
      'reopen battle-gen5ou-1 practiceplayer',
      'name',
      'pickIn',
    ])
    expect([...ctx.seen]).toEqual(['crashed', 'lost-crashed'])
    expect(ctx.misses).toEqual([])
  })

  it('misses when the new tab has another name than the closed one', async () => {
    let names = 0
    const name = () => Promise.resolve((names += 1) === 1 ? 'Practice Player' : 'practiceplayer')
    const ctx: PracticeCtx = { ...ctxFor('closed'), showdown: { ...driver, name } }
    await playMenu(ctx, OPEN)
    expect(ctx.misses).toEqual([
      't3-turn-r7: the new tab is named "practiceplayer", not "Practice Player"',
    ])
  })

  it('answers first in the tab through the driver', async () => {
    const ctx = ctxFor('showdownFirst')
    await playMenu(ctx, OPEN)
    expect(state.calls).toEqual(['ownChoice battle-gen5ou-1 move 1|7'])
    expect([...ctx.seen]).toEqual(['showdownFirst'])
    expect(ctx.misses).toEqual([])
  })

  // Scene: a double's first menu, which the page closes for the player; the scene fails by name if the
  // menu stays open or the page hands out a choice.
  it('answers first at a double’s first menu and sees the first close', async () => {
    const ctx = ctxFor('firstClose')
    await playMenu(ctx, OPEN)
    expect(state.calls).toEqual(['ownChoice battle-gen5ou-1 move 1|7'])
    expect([...ctx.seen]).toEqual(['firstClose'])
    expect(ctx.misses).toEqual([])
  })
})
