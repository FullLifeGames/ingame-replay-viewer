import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../../gen5/backend/replay.fixtures'
import type { LiveReason } from '../../gen5/live-round'
import { LATE_LINE, refusalLine, refusedLine, showdownLine, stopLine } from './live-words'

const REASONS: readonly LiveReason[] = [
  'absent',
  'active',
  'disabled',
  'double',
  'fainted',
  'locked',
  'other',
  'trapped',
  'wait',
  'none',
]

// Scene: Black 2 prints a line of ours in its text box; a character the font lacks would print as
// a fallback.
describe('the lines Black 2 prints', () => {
  it('give every reason a line in the font', () => {
    const { chars } = REPLAY_NUMBERS.font
    for (const line of [...REASONS.map(refusalLine), LATE_LINE]) {
      expect(Array.from(line).filter((char) => !chars.includes(char))).toEqual([])
    }
  })

  // Scene: the player picked a choice-locked Pokémon's other move, which Showdown refuses itself.
  it("print Showdown's own refusal without its bracket", () => {
    expect(showdownLine("[Invalid choice] Can't move: Starmie's Hydro Pump is disabled")).toBe(
      "Can't move: Starmie's Hydro Pump is disabled",
    )
  })
})

// Scene: the page refuses a battle before the emulator starts, and says why on its status line.
describe('the status line', () => {
  it('names the member, the level and the generation it refuses', () => {
    expect(refusedLine({ kind: 'level', name: 'Egg', level: 50 })).toMatch(/Egg is level 50/)
    expect(refusedLine({ kind: 'illusion', name: 'Fox' })).toMatch(/Fox/)
    expect(refusedLine({ kind: 'gen', gen: 4 })).toMatch(/Gen 4/)
    expect(refusedLine({ kind: 'preview' })).toMatch(/Team Preview/)
    expect(refusedLine({ kind: 'double' })).toMatch(/double/)
    expect(refusedLine({ kind: 'turn', turn: 3 })).toBe(
      'Black 2 joins a battle at its first turn only, and this one is at turn 3. Play it in your Showdown tab.',
    )
  })

  it('sends the player to the Showdown tab when it stops', () => {
    expect(stopLine('the log changed block b4')).toMatch(/b4.*Showdown tab/)
  })
})
