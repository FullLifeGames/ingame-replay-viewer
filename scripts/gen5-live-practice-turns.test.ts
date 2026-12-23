import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { OpenMenu, PracticeCtx } from './gen5-live-practice-steps'
import { playShort, type ShortActs, stands } from './gen5-live-practice-turns'

const state = vi.hoisted(() => ({
  /** Showdown's battle, one look after the other; the last one stays. */
  looks: [] as { rqid: number; turn: number; forced?: boolean }[],
  turn: 1,
  /** The add-on's answer to the last press. */
  sent: undefined as { press: number; refused?: string } | undefined,
  messages: [] as string[],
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
    const look = state.looks.length > 1 ? state.looks.shift() : state.looks[0]
    if (look === undefined) return undefined
    state.turn = look.turn
    return { request: { rqid: look.rqid, requestType: look.forced ? 'switch' : 'move' } }
  },
}))

const ctx = () =>
  ({
    misses: [],
    battle: { ended: () => state.ended, turn: () => state.turn },
    tabs: { store: { get: () => state.sent } },
    module: { storedMessages: () => state.messages },
  }) as unknown as PracticeCtx
const open = (rqid: number) => ({ rqid, name: `t1-turn-r${String(rqid)}` }) as OpenMenu
/** The mark of a pick at the menu of request 3 in turn 1, as press 1. */
const PICK = { open: open(3), press: 1, turn: 1, errors: 0 }

beforeEach(() => {
  Object.assign(state, {
    looks: [],
    turn: 1,
    sent: { press: 1 },
    messages: [],
    phase: 'playing',
    ended: false,
  })
})

// Scene: the player picks in the game, the add-on sends the pick, and it stands in Showdown's
// battle once Showdown goes on to the next turn or asks for a Pokemon to send in (#185).
describe('stands', () => {
  it('waits until Showdown goes on to the next turn', async () => {
    state.looks = [
      { rqid: 3, turn: 1 },
      { rqid: 5, turn: 1 },
      { rqid: 5, turn: 2 },
    ]
    await expect(stands(ctx(), PICK, 1000)).resolves.toBe(true)
    expect(state.turn).toBe(2)
  })

  it('takes a forced switch in the same turn, and a battle that ended on the pick', async () => {
    state.looks = [{ rqid: 5, turn: 1, forced: true }]
    await expect(stands(ctx(), PICK, 1000)).resolves.toBe(true)
    state.looks = [{ rqid: 3, turn: 1 }]
    state.ended = true
    await expect(stands(ctx(), PICK, 1000)).resolves.toBe(true)
  })

  // Scene: Showdown answers the pick with "[Unavailable choice]" and asks again under a new ID.
  it('does not count a new request after a refused pick', async () => {
    state.looks = [{ rqid: 5, turn: 1 }]
    await expect(stands(ctx(), PICK, 0)).resolves.toBe(false)
    state.looks = [{ rqid: 5, turn: 1, forced: true }]
    state.messages = ["|request|{}\n|error|[Unavailable choice] Can't switch"]
    await expect(stands(ctx(), PICK, 60_000)).resolves.toBe(false)
    state.messages = []
    state.sent = { press: 1, refused: 'late' }
    await expect(stands(ctx(), PICK, 60_000)).resolves.toBe(false)
  })

  it('does not count a pick the add-on never sent', async () => {
    state.looks = [{ rqid: 5, turn: 2 }]
    for (const sent of [undefined, { press: 7 }]) {
      state.sent = sent
      await expect(stands(ctx(), PICK, 0)).resolves.toBe(false)
    }
  })

  it('gives up on a page that stopped', async () => {
    state.looks = [{ rqid: 5, turn: 2 }]
    state.phase = 'stopped'
    await expect(stands(ctx(), PICK, 60_000)).resolves.toBe(false)
  })
})

// Scene: a run of two turns ends once the game has played the second one, with no winner.
describe('playShort', () => {
  /** A run whose menus are `list`; each pick sends Showdown on to the next turn. */
  function acts(list: (OpenMenu | 'end')[], did: string[]): ShortActs {
    let press = 0
    return {
      next: () => {
        const menu = list.shift() ?? 'end'
        did.push(menu === 'end' ? 'end' : `menu ${String(menu.rqid)}`)
        return Promise.resolve(menu)
      },
      play: (menu) => {
        press += 1
        did.push(`pick ${String(menu.rqid)}`)
        state.sent = { press }
        state.looks = [{ rqid: menu.rqid + 2, turn: state.turn + 1 }]
        return Promise.resolve(press)
      },
      ended: () => {
        did.push('ended')
        return Promise.resolve()
      },
    }
  }

  it('waits for the menu after its last pick', async () => {
    const run = ctx()
    const did: string[] = []
    await playShort(run, 2, acts([open(3), open(5), open(7)], did))
    expect(did).toEqual(['menu 3', 'pick 3', 'menu 5', 'pick 5', 'menu 7'])
    expect([run.stood, run.misses]).toEqual([2, []])
  })

  it('plays the battle to its end when the last pick ends it', async () => {
    const did: string[] = []
    await playShort(ctx(), 1, acts([open(3), 'end'], did))
    expect(did).toEqual(['menu 3', 'pick 3', 'end', 'ended'])
  })

  // Scene: the page stops while the game plays the last pick's turn.
  it('fails when the game never reaches what follows the last pick', async () => {
    const list = [open(3)]
    const all = acts(list, [])
    const next = () =>
      list.length > 0 ? all.next() : Promise.reject(new Error('no menu: the page stopped'))
    await expect(playShort(ctx(), 1, { ...all, next })).rejects.toThrow(/the page stopped/)
  })

  it('throws at a pick that does not stand', async () => {
    const run = ctx()
    const play = () => Promise.resolve(9)
    await expect(playShort(run, 2, { ...acts([open(3)], []), play }, 0)).rejects.toThrow(
      /did not stand in Showdown/,
    )
    expect(run.stood).toBe(0)
  })

  it('misses a battle that ends before the picks it wants', async () => {
    const run = ctx()
    await playShort(run, 3, acts([], []))
    expect(run.misses).toEqual(['the battle ended after 0 of 3 picks'])
  })
})
