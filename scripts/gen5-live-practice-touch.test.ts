import type { Page } from '@playwright/test'
import type * as LivePage from './gen5-live-page.ts'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { pageTouch, pressLine, readyForTouch } from './gen5-live-practice-touch'

const state = vi.hoisted(() => ({ lines: [] as string[] }))

vi.mock('./gen5-page.ts', () => ({ log: (line: string) => state.lines.push(line) }))
vi.mock('./gen5-live-page.ts', async (original) => ({
  ...(await original<typeof LivePage>()),
  waitFrames: (_page: unknown, n: number) => {
    state.lines.push(`(${String(n)} frames)`)
    return Promise.resolve()
  },
}))

/** What the fake Gen 5 page reports at each look: hidden with no focus, then in front. */
const HIDDEN = { visible: false, focus: false, down: 0, up: 0, elsewhere: 0 }
const SHOWN = { ...HIDDEN, visible: true, focus: true }

/** A crashed tab that closes at the second look, and a Gen 5 page that shows after its front. */
function fakeTabs(looks: (typeof HIDDEN)[]) {
  let closedLooks = 0
  const s = { isClosed: () => (closedLooks += 1) > 1 }
  const p = {
    bringToFront: () => {
      state.lines.push('(front)')
      return Promise.resolve()
    },
    evaluate: () => Promise.resolve(looks.length > 1 ? looks.shift() : looks[0]),
  }
  return { s: s as unknown as Page, p: p as unknown as Page }
}

beforeEach(() => {
  state.lines = []
})

// Scene (R48): after the crash the run taps the game's lower screen; before the taps it waits
// until the page can take them, and logs each thing it waited for, so a miss names its cause.
describe('readyForTouch', () => {
  it('waits for the close, the front, the page shown with focus and the frames, in order', async () => {
    await readyForTouch(fakeTabs([HIDDEN, HIDDEN, SHOWN]))
    const said = state.lines.map((line) => line.replace(/\d+(\.\d+)? s/, 'N s'))
    expect(said).toEqual([
      'touch wait: the crashed tab closed after N s',
      '(front)',
      'touch wait: the Gen 5 page is in front',
      'touch wait: the page is hidden, without focus',
      'touch wait: the page is visible, with focus after N s',
      '(120 frames)',
      'touch wait: 120 frames played',
    ])
  })

  it('says what it waited for in vain, and goes on', async () => {
    const { p } = fakeTabs([HIDDEN])
    const s = { isClosed: () => false } as unknown as Page
    await readyForTouch({ s, p }, 300)
    const said = state.lines.join('\n')
    expect(said).toMatch(/^touch wait: the crashed tab is still open after 0\.\d s$/m)
    expect(said).toMatch(/^touch wait: the page is still hidden, without focus after 0\.\d s$/m)
  })
})

// Scene: the run reads what the canvas got from the taps, for the line of each pick by touch.
describe('the canvas count', () => {
  it('reads the counter from the page', async () => {
    const { p } = fakeTabs([{ ...SHOWN, down: 3, up: 2, elsewhere: 1 }])
    expect(await pageTouch(p)).toEqual({ ...SHOWN, down: 3, up: 2, elsewhere: 1 })
  })

  it('says how many presses of the taps reached the canvas', () => {
    const before = { ...SHOWN, down: 1, up: 1, elsewhere: 0 }
    expect(pressLine(before, { ...before, down: 3, up: 3 }, 2)).toBe(
      'the canvas got 2 of 2 presses and 2 releases, 10 frames held',
    )
    expect(pressLine(before, { ...before, elsewhere: 2, visible: false, focus: false }, 2)).toBe(
      'the canvas got 0 of 2 presses and 0 releases, 10 frames held; 2 went elsewhere; the page was hidden, without focus',
    )
    expect(pressLine(undefined, undefined, 2)).toBe('the page holds no canvas count')
  })
})
