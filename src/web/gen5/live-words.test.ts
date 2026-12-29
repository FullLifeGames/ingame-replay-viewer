import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../../gen5/backend/replay.fixtures'
import type { PlaceReason } from '../../live/answer'
import { FirstUnknownError } from '../../live/first-unknown'
import { GameTypeRefusal } from '../../script/errors'
import { LiveRefusalError, LiveStopError } from '../../gen5/backend/live-refusal'
import {
  errorLine,
  LATE_LINE,
  refusalLine,
  refusedLine,
  showdownLine,
  stopLine,
} from './live-words'

const REASONS: readonly PlaceReason[] = [
  'absent',
  'active',
  'disabled',
  'fainted',
  'locked',
  'other',
  'trapped',
  'wait',
  'none',
  'target',
  'twice',
]

/** The player's part of every stop, before its reason. */
const STOP =
  'Black 2 stopped following this battle. Your picks here no longer reach Showdown. Finish it in your Showdown tab.'

// Scene: Black 2 prints a line of ours in its text box; a character the font lacks would print as
// a fallback.
describe('the lines Black 2 prints', () => {
  it('give every reason a line in the font', () => {
    const { chars } = REPLAY_NUMBERS.font
    const single = REASONS.map((reason) => refusalLine(reason))
    const double = REASONS.flatMap((reason) => [0, 1].map((place) => refusalLine(reason, place)))
    for (const line of [...single, ...double, LATE_LINE]) {
      expect(line).not.toBe('')
      expect(Array.from(line).filter((char) => !chars.includes(char))).toEqual([])
    }
  })

  // Scene: two Pokémon of the player's picked, and the right one's move is disabled.
  it('name the Pokémon of a double by its place', () => {
    expect(refusalLine('disabled')).toBe('That move is disabled. Pick another move.')
    expect(refusalLine('disabled', 0)).toBe(
      'Left Pokemon: That move is disabled. Pick another move.',
    )
    expect(refusalLine('disabled', 1)).toBe(
      'Right Pokemon: That move is disabled. Pick another move.',
    )
  })

  // Scene: the right Pokémon of a double has no pick at a turn's menu; nobody is sent in there.
  it('word a turn’s empty place as a move or a switch, a forced list’s as a send-in', () => {
    expect(refusalLine('none', 1, true)).toBe('Right Pokemon: Pick a move or a Pokemon.')
    expect(refusalLine('none', 1)).toBe('Right Pokemon: Pick a Pokemon to send in.')
    expect(refusalLine('fainted', 0, true)).toBe(refusalLine('fainted', 0))
  })

  // Scene: the player picked a choice-locked Pokémon's other move, which Showdown refuses itself.
  it("print Showdown's own refusal without its bracket", () => {
    // The add-on keeps the reason of a pick made on Showdown to itself (#270).
    expect(showdownLine('[Invalid choice]')).toBe('Showdown refused your pick.')
    expect(showdownLine("[Invalid choice] Can't move: Starmie's Hydro Pump is disabled")).toBe(
      "Can't move: Starmie's Hydro Pump is disabled",
    )
  })
})

// Scene: the page refuses a battle before the emulator starts, and says why on its status line.
describe('the status line', () => {
  it('names the generation it refuses', () => {
    expect(refusedLine({ kind: 'gen', gen: 4 })).toMatch(/Gen 4/)
    expect(refusedLine({ kind: 'preview' })).toBe(
      'Black 2 plays only Gen 5 Random Battles and battles with Team Preview. Play it in your Showdown tab.',
    )
  })

  // Scene: the Showdown tab reloaded, and the log leaves open who came in first (#260).
  it.each([
    ['disguise', "because your Zoroark's disguise hides who came in."],
    ['alike', 'because you have two Pokémon named Zoroark.'],
    ['forme', 'because your Zoroark changed its forme.'],
    ['item', "because the battle's log does not show what item your Zoroark held at the start."],
    ['copied', 'because your Zoroark copied moves.'],
    ['order', "because the battle's log does not show when your Zoroark came in."],
    ['party', "because the battle's log does not show how your party got into its order."],
  ] as const)('says why it cannot catch up: %s', (why, words) => {
    expect(errorLine(new FirstUnknownError(why, 'Zoroark'))).toBe(
      `Black 2 cannot catch up with this battle, ${words} Go on in your Showdown tab.`,
    )
  })

  // Scene: a friend challenges the player to a triple battle.
  it.each(['triples', 'rotation', 'multi'])('refuses a battle of %s by its name', (gameType) => {
    expect(errorLine(new GameTypeRefusal(3, gameType))).toBe(
      `Black 2 plays singles and doubles only, and Showdown calls this battle "${gameType}". Play it in your Showdown tab.`,
    )
  })

  it('sends the player to the Showdown tab when it stops', () => {
    expect(stopLine('the log changed block b4')).toMatch(/Showdown tab\..*b4/)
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
      `${STOP} Reason: you picked Surf in Black 2, and your Pokémon on Showdown does not know it.`,
    )
    const slot = { kind: 'slot', slot: 2, game: 'Dragonite', showdown: 'Ferrothorn' } as const
    expect(errorLine(new LiveStopError('the game holds Dragonite', slot))).toBe(
      `${STOP} Reason: the game holds Dragonite in slot 2 of your team, and Showdown holds Ferrothorn there.`,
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
