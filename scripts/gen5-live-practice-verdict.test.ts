import type { Page } from '@playwright/test'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PracticeCtx } from './gen5-live-practice-steps'
import {
  endFaults,
  openingLine,
  secureFault,
  summary,
  watchPage,
} from './gen5-live-practice-verdict'

const lines = vi.hoisted((): string[] => [])
vi.mock('./gen5-page.ts', () => ({ log: (line: string) => lines.push(line), logSave: vi.fn() }))

const STOPPED = 'Black 2 stopped following this battle. Reason: step 18 did not hold.'

/** A Gen 5 page at `phase` with `status` above the game, a secure context or not, whose game plays
 * `pace` frames between two looks. */
function page(phase: string, secure = false, pace = 0) {
  const listeners = new Map<string, (value: unknown) => void>()
  let frame = 900
  const answer = (what: unknown) => {
    if (what === 'isSecureContext') return secure
    if (!String(what).includes('.frames()')) return { phase }
    frame += pace
    return frame
  }
  const fake = {
    on: (event: string, listener: (value: unknown) => void) => listeners.set(event, listener),
    // The run asks for the secure context by name, for the progress and the frames by function.
    evaluate: (what: unknown) => Promise.resolve(answer(what)),
    locator: () => ({ textContent: () => Promise.resolve(STOPPED) }),
  }
  return { fake: fake as unknown as Page, listeners }
}

/** A run's context that came through every scene with no miss. */
function ctx(p: Page, seen: string[], stood?: number): PracticeCtx {
  return {
    p,
    seen: new Set(seen),
    misses: [],
    menus: 3,
    keys: 9,
    taps: 2,
    parties: { checked: 3, same: 3 },
    stood,
  } as unknown as PracticeCtx
}

const ALL = ['turn', 'winner']

beforeEach(() => {
  lines.length = 0
})

// Scene: the page throws while the run plays in it; the battle still goes on, but the run must
// fail and name the error (#185).
describe('a page that throws', () => {
  it('fails the run and names each error in the summary', async () => {
    const { fake, listeners } = page('playing')
    const errors: string[] = []
    watchPage(fake, 'http://gen5.test:5186', errors)
    listeners.get('pageerror')?.(new Error('no digest'))
    const run = ctx(fake, ALL)
    await endFaults(run, errors)
    expect(summary(run, { wanted: ALL, errors })).toBe(1)
    expect(run.misses).toEqual(['the page threw: no digest'])
    expect(lines).toContain('page errors: 1: no digest')
  })

  it('passes a run whose page threw nothing and never stopped', async () => {
    const { fake } = page('ended')
    const run = ctx(fake, ALL)
    await endFaults(run, [])
    expect(summary(run, { wanted: ALL, errors: [] })).toBe(0)
    expect(lines).toContain('page errors: 0')
  })
})

// Scene: the page stops following the battle in the opening. Black 2 would play on by itself, so
// the run fails, repeats the page's own sentence and looks whether the game stands still (#185).
describe('a page that stopped', () => {
  it('fails the run with the page’s sentence in the summary', async () => {
    const { fake } = page('stopped')
    const run = ctx(fake, ALL)
    await endFaults(run, [], 0)
    expect(lines).toContain('the game stands still since the page stopped')
    expect(run.misses).toEqual([`the page stopped: "${STOPPED}"`])
    lines.length = 0
    expect(summary(run, { wanted: ALL, errors: [] })).toBe(1)
    expect(lines).toContain(`the page stopped: "${STOPPED}"`)
  })

  it('names a game that plays on after the stop', async () => {
    const run = ctx(page('stopped', false, 30).fake, ALL)
    await endFaults(run, [], 0)
    expect(run.misses).toContain('the game played 30 frames after the page stopped')
  })
})

// Scene: a run asked for three picks needs no winner and none of the tab's scenes.
describe('the summary of a short run', () => {
  it('passes once the picks stand in Showdown’s battle, whatever scenes did not come', () => {
    const run = ctx(page('menu').fake, ['turn'], 3)
    expect(summary(run, { wanted: ALL, errors: [], turns: 3 })).toBe(0)
    expect(lines).toContain('picks of the game in Showdown’s battle: 3 of 3 wanted')
  })

  it('fails with a pick short', () => {
    const run = ctx(page('menu').fake, ['turn'], 2)
    expect(summary(run, { wanted: ALL, errors: [], turns: 3 })).toBe(1)
  })

  it('fails a whole battle that lacks a scene, as before', () => {
    const run = ctx(page('ended').fake, ['turn'])
    expect(summary(run, { wanted: ALL, errors: [] })).toBe(1)
    expect(lines.join('\n')).toContain('lacking: winner')
  })
})

// Scene: the run asked for plain HTTP, and the browser must give the page no secure context, or
// the run would prove nothing.
describe('secureFault', () => {
  it('names a secure context a run over plain HTTP met', async () => {
    await expect(secureFault(page('menu', true).fake, true)).resolves.toMatch(/secure context/)
  })

  it('passes an insecure page, and asks nothing of a run that did not want one', async () => {
    await expect(secureFault(page('menu', false).fake, true)).resolves.toBeUndefined()
    await expect(secureFault(page('menu', true).fake, false)).resolves.toBeUndefined()
  })
})

// Scene: the builder reads how long the opening took before the first menu.
describe('openingLine', () => {
  const mark = (name: string, frame: number) => ({ name, frame })

  it('counts the frames from the battle’s start to the first menu', () => {
    const marks = [mark('battle-start-001', 279), mark('battle-start', 318), mark('action', 1500)]
    expect(openingLine(marks)).toBe('the opening took 1182 frames from battle-start to action')
  })

  it('says when a mark is missing', () => {
    expect(openingLine([mark('battle-start', 318)])).toBe('the opening has no frame count')
  })
})
