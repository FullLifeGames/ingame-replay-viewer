import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { OpenMenu, PracticeCtx } from './gen5-live-practice-steps'
import { playShort, stands } from './gen5-live-practice-turns'

const state = vi.hoisted(() => ({
  /** The open request's ID in Showdown's battle, one look after the other; the last one stays. */
  rqids: [] as number[],
  phase: 'playing',
  ended: false,
}))

vi.mock('./gen5-page.ts', () => ({ log: () => undefined }))
vi.mock('./gen5-live-waits.ts', () => ({
  LOOK_MS: 1,
  miss: (ctx: { misses: string[] }, what: string) => ctx.misses.push(what),
  pause: () => Promise.resolve(),
}))
vi.mock('./gen5-live-page.ts', () => ({
  livePage: () => ({ progress: () => Promise.resolve({ phase: state.phase }) }),
  shot: () => Promise.resolve(),
}))
vi.mock('./gen5-live-practice-steps.ts', () => ({
  stored: () => {
    const rqid = state.rqids.length > 1 ? state.rqids.shift() : state.rqids[0]
    return rqid === undefined ? undefined : { request: { rqid } }
  },
}))

const ctx = () => ({ misses: [], battle: { ended: () => state.ended } }) as unknown as PracticeCtx
const open = (rqid: number) => ({ rqid, name: `t1-turn-r${String(rqid)}` }) as OpenMenu

beforeEach(() => {
  Object.assign(state, { rqids: [], phase: 'playing', ended: false })
})

// Scene: the player picks in the game, and the pick stands in Showdown's battle once Showdown
// asks its next request (#185).
describe('stands', () => {
  it('waits until Showdown asks its next request', async () => {
    state.rqids = [3, 3, 5]
    await expect(stands(ctx(), open(3), 1000)).resolves.toBe(true)
  })

  it('takes a battle that ended on the pick', async () => {
    state.rqids = [3]
    state.ended = true
    await expect(stands(ctx(), open(3), 1000)).resolves.toBe(true)
  })

  it('gives up on a request that never moves, and on a page that stopped', async () => {
    state.rqids = [3]
    await expect(stands(ctx(), open(3), 0)).resolves.toBe(false)
    state.phase = 'stopped'
    await expect(stands(ctx(), open(3), 60_000)).resolves.toBe(false)
  })
})

// Scene: a run of three turns ends after its third pick, with no winner.
describe('playShort', () => {
  const menus = (): (OpenMenu | 'end')[] => [open(3), open(5), open(7), open(9)]

  it('ends once the picks it wants stand', async () => {
    const list = menus()
    const run = ctx()
    const picked: number[] = []
    await playShort(run, 2, {
      next: () => Promise.resolve(list.shift() ?? 'end'),
      play: (menu) => {
        picked.push(menu.rqid)
        state.rqids = [menu.rqid + 2]
        return Promise.resolve()
      },
    })
    expect([picked, run.stood, run.misses]).toEqual([[3, 5], 2, []])
  })

  it('throws at a pick that does not reach Showdown', async () => {
    state.rqids = [3]
    const run = ctx()
    const acts = { next: () => Promise.resolve(open(3)), play: () => Promise.resolve() }
    await expect(playShort(run, 2, acts, 0)).rejects.toThrow(/did not reach Showdown/)
    expect(run.stood).toBe(0)
  })

  it('misses a battle that ends before the picks it wants', async () => {
    const run = ctx()
    await playShort(run, 3, { next: () => Promise.resolve('end'), play: () => Promise.resolve() })
    expect(run.misses).toEqual(['the battle ended after 0 of 3 picks'])
  })
})
