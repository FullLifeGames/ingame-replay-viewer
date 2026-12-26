import type { Page } from '@playwright/test'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Picks from './gen5-live-practice-picks'
import type * as Controls from './gen5-live-controls'
import { doubleIn } from './gen5-live-practice-double'
import { leftMenu } from './gen5-live-waits'
import { type OpenMenu, pickIn, type PracticeCtx, waitMenu } from './gen5-live-practice-steps'

interface Progress {
  phase: string
  rqid?: number
}

/** What the fakes record: the run's lines and each act on the Gen 5 page. */
const state = vi.hoisted(() => {
  const progress: Progress = { phase: 'waiting' }
  return {
    lines: [] as string[],
    acts: [] as string[],
    frame: 0,
    still: false,
    /** What the page's progress says. */
    progress,
    /** The element over the next tap, once. */
    covered: undefined as string | undefined,
  }
})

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
    progress: () => Promise.resolve(state.progress),
    choices: () => Promise.resolve([]),
    frames: () => Promise.resolve((state.frame += 1000)),
  }),
  partyCheck: () => Promise.resolve({ line: '', ok: true }),
  shot: () => Promise.resolve(),
}))
vi.mock('./gen5-live-practice-touch.ts', () => ({
  pageTouch: () => Promise.resolve(undefined),
  pressLine: () => 'the page holds no canvas count',
}))
vi.mock('./gen5-live-controls.ts', async (original) => ({
  coveredMiss: (await original<typeof Controls>()).coveredMiss,
  showLower: () => Promise.resolve(),
  pressKeys: (_page: unknown, keys: string[]) => {
    state.acts.push(`keys ${keys.join(' ')}`)
    return Promise.resolve()
  },
  waitFrames: () => Promise.resolve(),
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
    const covered = state.covered
    state.covered = undefined
    if (covered !== undefined)
      return Promise.resolve({ hits: [`${taps[0]?.name ?? ''} not pressed: ${covered}`], covered })
    return Promise.resolve({ hits: taps.map(({ name }) => `${name} on canvas.ejs_canvas`) })
  },
}))

const page = {} as unknown as Page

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
  state.progress = { phase: 'waiting' }
  state.covered = undefined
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

// Scene: the page stopped following the battle and paused the game (#185). The run names the stop
// at once; it does not take the paused game for a still emulator and play it on.
describe('waitMenu with a page that stopped', () => {
  it('stops with the page’s phase before the stall watch looks', async () => {
    state.still = true
    state.progress = { phase: 'stopped' }
    const module = { storedMessages: () => [], PracticeBattle: { ready: () => undefined } }
    const ctx = {
      ...fakeCtx(),
      module: module as unknown as typeof Picks,
      tabs: { store: new Map() } as unknown as PracticeCtx['tabs'],
      deadline: Date.now() + 60_000,
    }
    await expect(waitMenu(ctx)).rejects.toThrow(/no menu: \{"phase":"stopped"\}/)
    expect(state.acts).toEqual([])
  })
})

// Scene: the run picked on Showdown's buttons in the battle room, and the game's menu stays open until
// the turn comes (#260). The wait for the next menu passes over the one that is answered.
describe('waitMenu after a pick on Showdown', () => {
  const menuCtx = () => {
    const battle = {
      update: () => ({ request: { rqid: state.progress.rqid } }),
      ended: () => false,
      turn: () => 1,
    }
    const module = {
      storedMessages: () => [],
      PracticeBattle: { ready: () => battle },
      menuOf: () => 'turn',
    }
    return { ...fakeCtx(), module, tabs: {} } as unknown as PracticeCtx
  }

  it('waits for the menu of another request', async () => {
    state.progress = { phase: 'menu', rqid: 4 }
    const ctx = menuCtx()
    const looks = { round: vi.fn(() => Promise.resolve()), menu: () => undefined }
    looks.round.mockImplementation(() => {
      if (looks.round.mock.calls.length === 3) state.progress = { phase: 'menu', rqid: 6 }
      return Promise.resolve()
    })
    const next = await waitMenu(Object.assign(ctx, { watch: looks }), 4)
    expect(next).toMatchObject({ rqid: 6 })
  })

  it('takes an open menu where no request is answered', async () => {
    state.progress = { phase: 'menu', rqid: 4 }
    expect(await waitMenu(menuCtx())).toMatchObject({ rqid: 4 })
  })
})

// Scene: the emulator stands paused while the page still shows the menu the run waits to leave.
describe('leftMenu with a still emulator', () => {
  it('stops with the reason of the stall watch', async () => {
    state.still = true
    state.progress = { phase: 'menu', rqid: 30 }
    // Without the watch the wait would end at its deadline with false.
    const ctx = { ...fakeCtx(), deadline: Date.now() + 400 } as PracticeCtx
    await expect(leftMenu(ctx.p, ctx.deadline, 30)).rejects.toThrow('the emulator played no frame')
  })
})

// Scene (#199): a bar covered the first tap. The pick stops there, no choice is waited for, and
// the run goes to its retry, whose miss names the element.
describe('a tap another element covers', () => {
  it('ends a single’s pick at once and names the element in the miss', async () => {
    state.covered = 'button.ejs_menu_button'
    const ctx = fakeCtx()
    await expect(pickIn(ctx, open, option)).rejects.toThrow(/took no choice/)
    expect(ctx.misses).toEqual([
      't11-fainted-r30: a tap was not pressed, button.ejs_menu_button lies over the canvas; keys once more',
    ])
  })

  it('presses no later screen of a double’s pick, and keeps the lines', async () => {
    state.covered = 'button.ejs_menu_button'
    const pair = {
      asks: true,
      places: [
        { kind: 'switch', slot: 2, at: 0 },
        { kind: 'switch', slot: 3, at: 1 },
      ],
    }
    const got = await doubleIn(fakeCtx(), open, pair as never, true)
    expect(got.covered).toBe('button.ejs_menu_button')
    expect(got.by).toMatch(/^taps slot3 not pressed: button\.ejs_menu_button/)
    expect(state.acts.filter((act) => act.startsWith('taps'))).toHaveLength(1)
  })

  it('keeps the lines and the press count of a key pick’s tap-only screens', async () => {
    const pair = {
      asks: true,
      places: [
        { kind: 'switch', slot: 2, at: 0 },
        { kind: 'switch', slot: 3, at: 1 },
      ],
    }
    const got = await doubleIn(fakeCtx(), open, pair as never, false)
    expect(got.covered).toBeUndefined()
    expect(got.by).toMatch(
      /^taps only \(.*\); .*on canvas\.ejs_canvas.*; the page holds no canvas count$/,
    )
  })
})
