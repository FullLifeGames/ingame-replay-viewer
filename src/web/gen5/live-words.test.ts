import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../../gen5/backend/replay.fixtures'
import type { LiveReason } from '../../gen5/live-round'
import { LiveRefusalError, LiveStopError } from '../../gen5/backend/live-refusal'
import {
  errorLine,
  LATE_LINE,
  refusalLine,
  refusedLine,
  showdownLine,
  stopLine,
} from './live-words'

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
      expect(line).not.toBe('')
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

  // Scene: a custom game let in a team over 510 EVs, or a stat no spread reaches.
  it('names the member and the stat Black 2 cannot give', () => {
    const stat = { name: 'Spe', value: 999, level: 100 }
    expect(refusedLine({ kind: 'spread', who: 'your Star', stat })).toBe(
      'Black 2 cannot give your Star its Spe of 999: no IV, EV and nature reach it at level 100. Play it in your Showdown tab.',
    )
    expect(refusedLine({ kind: 'spread', who: 'your Lax' })).toBe(
      'Black 2 cannot give your Lax its stats within 510 EVs. Play it in your Showdown tab.',
    )
    expect(refusedLine({ kind: 'spread', who: 'your Lax', hiddenPower: 'Fire' })).toBe(
      'Black 2 cannot give your Lax its stats and Hidden Power Fire within 510 EVs. Play it in your Showdown tab.',
    )
  })

  it('names the move Gen 5 lacks', () => {
    expect(refusedLine({ kind: 'move', id: 'moonblast' })).toBe(
      'Black 2 does not know the move moonblast of your team. Play it in your Showdown tab.',
    )
  })

  // Scene: the game's front and Showdown's hold different moves, as after a Transform the game did
  // not play, and the player picks one Showdown's front lacks.
  it('says why it stopped in words a player reads', () => {
    const move = new LiveStopError('the game picked Surf', { kind: 'move', move: 'Surf' })
    expect(errorLine(move)).toBe(
      'Black 2 stopped following this battle: you picked Surf in Black 2, and your Pokémon on Showdown does not know it. Finish it in your Showdown tab.',
    )
    const slot = { kind: 'slot', slot: 2, game: 'Dragonite', showdown: 'Ferrothorn' } as const
    expect(errorLine(new LiveStopError('the game holds Dragonite', slot))).toBe(
      'Black 2 stopped following this battle: the game holds Dragonite in slot 2 of your team, and Showdown holds Ferrothorn there. Finish it in your Showdown tab.',
    )
  })

  it('says a refusal by its words and any other error as the stop', () => {
    const preview = new LiveRefusalError('no preview', { kind: 'preview' })
    expect(errorLine(preview)).toBe(refusedLine({ kind: 'preview' }))
    expect(errorLine(new Error('the log changed block b4'))).toBe(
      stopLine('the log changed block b4'),
    )
  })
})
