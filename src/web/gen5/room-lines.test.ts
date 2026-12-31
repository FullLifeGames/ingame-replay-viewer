// The live lines in Showdown's battle room while Black 2 shows its top screen alone (#257).
import { describe, expect, it } from 'vitest'

import type { LiveProgress } from '../../gen5/hook'
import { roomWords } from '../live/room-words'
import { HELD_LINE, HELD_WAITS, OWN_WAITS } from '../practice/live-said'
import { OWN_LINE, SENT_LINE } from './live-words'
import { aboveLine, NEXT_BELOW, pickLine, TURN_BELOW, WAITS_BELOW } from './room-lines'

const at = (phase: LiveProgress['phase'], menu?: LiveProgress['menu']): LiveProgress => ({
  phase,
  builds: 1,
  ...(menu && { menu }),
})

describe('the line that says where to pick', () => {
  it('names the lead before turn 1, once the game has its file', () => {
    const before = { ...at('waiting'), preview: true }
    expect(pickLine('top', before, true)).toBe(WAITS_BELOW)
    expect(pickLine('top', before, false)).toBe('')
    // The page has not read how far the battle is, or it stands past turn 1.
    expect(pickLine('top', at('waiting'), true)).toBe('')
    expect(pickLine('top', undefined, true)).toBe('')
  })

  it('names what each menu asks for', () => {
    expect(pickLine('top', at('menu', 'turn'), true)).toBe(TURN_BELOW)
    expect(pickLine('top', at('menu', 'fainted'), true)).toBe(NEXT_BELOW)
    expect(pickLine('top', at('menu', 'midTurn'), true)).toBe(NEXT_BELOW)
  })

  it.each(['loading', 'entry', 'playing', 'ended', 'stopped'] as const)(
    'leaves the word to the status line at %s',
    (phase) => {
      expect(pickLine('top', at(phase), true)).toBe('')
    },
  )

  // Scene: a low window, where the frame covers Showdown's buttons at an open menu.
  it('says to pick in the game at a menu with both screens', () => {
    expect(pickLine('both', at('menu', 'turn'), true)).toBe('Pick in the game.')
    for (const menu of ['fainted', 'midTurn'] as const) {
      expect(pickLine('both', at('menu', menu), true)).toBe('Pick your next Pokémon in the game.')
    }
  })

  it('says nothing with both screens while no menu is open, or another line speaks', () => {
    for (const phase of ['waiting', 'entry', 'playing', 'ended', 'stopped'] as const) {
      expect(pickLine('both', at(phase), true)).toBe('')
    }
    for (const above of [HELD_LINE, OWN_LINE, SENT_LINE]) {
      expect(pickLine('both', at('menu', 'turn'), true, above)).toBe('')
    }
  })
})

// Scene: the player picks a scenery with the turn's menu open and the top screen alone (#273).
describe('the line while a change of the scenery holds the menu', () => {
  it('still says where to pick', () => {
    const held: LiveProgress = { ...at('playing', 'turn'), changing: true }
    expect(pickLine('top', held, true)).toBe(TURN_BELOW)
    // The game takes no pick while the change holds its menu.
    expect(pickLine('both', held, true)).toBe('')
    const idle: LiveProgress = { ...at('playing'), changing: true }
    expect(pickLine('top', idle, true)).toBe('')
  })
})

// Scene: the player reloaded Showdown at turn 8 and pressed the button again (#260).
describe('the lines while the game goes to the turn of a late battle', () => {
  it('sends the player to Showdown’s buttons in both views, through each run on the way', () => {
    const words = "Black 2 is catching up. Pick on Showdown's buttons meanwhile."
    for (const phase of ['entry', 'playing'] as const) {
      for (const view of ['top', 'both'] as const) {
        expect(pickLine(view, { ...at(phase), going: 8 }, true)).toBe(words)
      }
    }
  })
})

describe('the line above the game', () => {
  // With both screens a pick in the game replaces the one on Showdown. The top screen takes none.
  it('says for a pick on Showdown what the player can do in each view', () => {
    expect(aboveLine(OWN_LINE, 'top')).toBe(OWN_WAITS)
    expect(aboveLine(OWN_LINE, 'both')).toBe(roomWords(OWN_LINE))
  })

  it('says the same of a pick that may have been made here, and names no place', () => {
    expect(aboveLine(HELD_LINE, 'top')).toBe(HELD_WAITS)
    expect(aboveLine(HELD_LINE, 'both')).toBe(HELD_LINE)
  })

  it('stays as it is for every other line', () => {
    const onTheWay = [
      'Your pick stands. Black 2 is starting.',
      'You picked on Showdown. Black 2 is catching up.',
    ]
    for (const line of ['', SENT_LINE, ...onTheWay]) {
      expect(aboveLine(line, 'top')).toBe(line)
      expect(aboveLine(line, 'both')).toBe(line)
    }
  })
})

// Scene: the lead was picked on Showdown, then the page was reloaded at Team Preview (#270).
describe('the line of the lead once the pick stands', () => {
  it('asks for no lead', () => {
    const before = { ...at('waiting'), preview: true }
    expect(pickLine('top', before, true, OWN_WAITS)).toBe('')
    expect(pickLine('top', before, true, HELD_WAITS)).toBe('')
    expect(pickLine('top', before, true, 'Your pick stands. Black 2 is starting.')).toBe('')
    expect(pickLine('top', before, true, '')).toBe(WAITS_BELOW)
    expect(pickLine('top', at('menu', 'turn'), true, OWN_WAITS)).toBe(TURN_BELOW)
  })
})
