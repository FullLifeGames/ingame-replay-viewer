import { describe, expect, it, vi } from 'vitest'

import { WAITS_BELOW } from '../src/web/gen5/room-lines'
import { PRACTICE_FORMAT } from '../src/web/practice/live-names'
import type { RoomRun } from './gen5-room-battle'
import { answering, foeTally, reportFoes, unwantedIn } from './gen5-room-foes'
import { RoomReport } from './gen5-room-report'
import type { Friend } from './live-room-friend'

const send = vi.fn()
vi.mock('./gen5-live-practice-client', () => ({
  clientFlow: () => ({ send: (_page: unknown, text: string) => void send(text) }),
}))

describe('the words a Random Battle’s frame must not show (#269)', () => {
  it('finds the call to pick a lead and the placeholder species', () => {
    expect(unwantedIn(WAITS_BELOW)).toEqual(['Pick your lead below'])
    expect(unwantedIn('Unown L1')).toEqual(['Unown'])
    expect(unwantedIn('Pick below, on Showdown’s buttons.')).toEqual([])
  })
})

describe('the report of the foes of a Random Battle (#269)', () => {
  const run = (menus: number, misses: string[], words: string[]) => {
    const report = new RoomReport(() => undefined)
    const foes = { ...foeTally(), menus, misses, words: new Set(words) }
    reportFoes({ report, foes } as unknown as RoomRun)
    return report.end(['foes', 'words'])
  }

  it('passes where each menu was as the server and no word showed', () => {
    expect(run(3, [], [])).toBe(0)
  })

  it.each([
    [0, [], []],
    [3, ['t2: the game holds no Golem'], []],
    [3, [], ['Unown']],
  ])('fails with %i menus, %j and %j', (menus, misses, words) => {
    expect(run(menus, misses, words)).toBe(1)
  })
})

describe('Blue’s answers in a whole Random Battle (#269)', () => {
  const request = (rqid: number, wait = false) => ({
    rqid,
    wait,
    json: JSON.stringify({ rqid, ...(wait ? { wait: true } : {}), side: { pokemon: [] } }),
  })

  function blue(open: () => ReturnType<typeof request> | undefined) {
    send.mockClear()
    const run = {
      options: { client: 'old', format: PRACTICE_FORMAT },
      blue: { evaluate: () => Promise.resolve(open()) },
      module: { practicePick: () => ({ choice: 'move 2' }) },
    } as unknown as RoomRun
    return answering({} as Friend, run, 'battle-gen5randombattle-1')
  }

  it('answers each request once and waits out a wait', async () => {
    let open = request(3, true)
    const friend = blue(() => open)
    await friend.sendIn()
    expect(send).not.toHaveBeenCalled()
    open = request(4)
    await friend.sendIn()
    await friend.sendIn()
    expect(send.mock.calls).toEqual([['/choose move 2']])
  })

  it('sends default where Showdown still holds the request after a while', async () => {
    vi.useFakeTimers()
    const friend = blue(() => request(4))
    await friend.sendIn()
    vi.advanceTimersByTime(60_000)
    await friend.sendIn()
    expect(send.mock.calls).toEqual([['/choose move 2'], ['/choose default']])
    vi.useRealTimers()
  })
})
