// The moves that Black 2's menu bars, on pokebw2's real numbers (#226): the turns of the game's own
// Disable, Heal Block, Encore and Taunt run out in the client as Showdown ends them, and each value
// holds the move and the user that the menu reads. CI generates the file before the check, so there
// a missing file fails the guard; on a machine without it the relation skips. CI's log is public,
// so the assertions name battles, moves and bars alone.
import { existsSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { emptyTally, FollowedBars } from '../src/gen5/backend/bars-battle-testing.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const FILE = GEN5_PATHS.bw2Json

it.runIf(Boolean(process.env.CI))('finds build/gen5/bw2.json under CI', () => {
  expect(existsSync(FILE), 'build/gen5/bw2.json exists').toBe(true)
})

describe.skipIf(!existsSync(FILE))('the barred moves on the real numbers', () => {
  it("the game's menu bars what Showdown bars", { timeout: 60_000 }, () => {
    const numbers = JSON.parse(readFileSync(FILE, 'utf8')) as Bw2Numbers
    const tally = emptyTally()
    for (const [seed, doubles] of [
      [101, false],
      [102, false],
      [103, false],
      [104, true],
      [108, true],
      [106, true],
    ] as const) {
      new FollowedBars({ seed, doubles }, numbers, tally).play(22)
    }
    expect(tally.mismatches).toEqual([])
    expect([...tally.bars.keys()]).toEqual(
      expect.arrayContaining(['Torment', 'Disable', 'Heal Block', 'Imprison', 'Gravity']),
    )
  })
})
