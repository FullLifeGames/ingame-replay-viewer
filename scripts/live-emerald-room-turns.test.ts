// The wait of the room run for a pick's line in the server's log (#258).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Battle } from './live-emerald-room-battle.ts'
import { shownAfter } from './live-emerald-room-turns.ts'
import { shownIn } from './live-room-log.ts'

/** Blue's Volt Switch stops the turn in its middle until Blue sends somebody in. */
const STOPPED = ['|turn|3', '|move|p2a: Jolteon|Volt Switch|p1a: Gogoat']
const PICK = '|move|p1a: Gogoat|Horn Leech|p2a: Raikou'

const read = (lines: readonly string[]) => shownIn(lines, 3, 'p1')

/** A battle whose log goes on once Blue's forced switch is answered, where `goesOn` says so. */
function battleWith(goesOn: boolean) {
  const log = [...STOPPED]
  const sendIn = vi.fn(() => {
    if (goesOn && !log.includes(PICK)) log.push('|switch|p2a: Raikou|Raikou, L80|100/100', PICK)
    return Promise.resolve()
  })
  const friend = { sendIn, log: () => Promise.resolve([...log]) }
  return { battle: { friend } as unknown as Battle, sendIn }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the wait for a pick’s line', () => {
  it('answers Blue’s forced switch, so that the turn goes on to the pick', async () => {
    const { battle } = battleWith(true)
    const shown = shownAfter(battle, read)
    await vi.advanceTimersByTimeAsync(61_000)
    await expect(shown).resolves.toEqual({ kind: 'move', name: 'Horn Leech' })
  })

  it('still ends with no pick where the line never comes', async () => {
    const { battle, sendIn } = battleWith(false)
    const shown = shownAfter(battle, read)
    await vi.advanceTimersByTimeAsync(61_000)
    await expect(shown).resolves.toBeUndefined()
    expect(sendIn).toHaveBeenCalled()
  })
})
