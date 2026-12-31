import { describe, expect, it, vi } from 'vitest'

import type * as Battle from './gen5-room-battle'
import type { RoomBattle } from './gen5-room-battle'
import { RoomReport } from './gen5-room-report'
import { playWhole } from './gen5-room-whole'

vi.mock('./gen5-live-practice-steps', () => ({ pickIn: () => Promise.resolve() }))
vi.mock('./gen5-room-end', () => ({ closeAtEnd: () => Promise.resolve() }))
vi.mock('./gen5-room-battle', async (original) => ({
  ...(await original<typeof Battle>()),
  menuOrEnd: () => Promise.resolve('end'),
}))

describe('the whole battle in the room (#269)', () => {
  it('reports the turns, the parties and the one load of the page', async () => {
    const lines: string[] = []
    const report = new RoomReport((line) => lines.push(line))
    const run = {
      report,
      shots: { red: () => Promise.resolve() },
      module: { practicePick: () => ({}) },
      loads: () => 1,
    }
    const ctx = { battle: { turn: () => 30 }, parties: { checked: 34, same: 34 } }
    const battle = { run, ctx, friend: { log: () => Promise.resolve(['|win|Red']) } }
    const whole = { ...battle, room: 'battle-1', before: { loads: 0 } } as unknown as RoomBattle

    await playWhole(whole, { name: 't1' } as Parameters<typeof playWhole>[1])

    expect(report.end(['loads', 'turns', 'parties'])).toBe(0)
  })
})
