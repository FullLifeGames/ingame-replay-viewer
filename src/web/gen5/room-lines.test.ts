// The live lines in Showdown's battle room while Black 2 shows its top screen alone (#257).
import { describe, expect, it } from 'vitest'

import type { LiveProgress } from '../../gen5/hook'
import { roomWords } from '../live/room-words'
import { OWN_LINE, SENT_LINE } from './live-words'
import {
  aboveLine,
  MENU_BACK,
  NEXT_BELOW,
  OWN_BELOW,
  pickLine,
  TURN_BELOW,
  WAITS_BELOW,
} from './room-lines'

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

  it('says nothing with both screens, where the game itself asks', () => {
    for (const phase of ['waiting', 'menu'] as const) {
      expect(pickLine('both', at(phase, 'turn'), true)).toBe('')
    }
  })
})

// Scene: the player goes to both screens while the game closes its first menu by keys, and no tap
// and no key reaches it for some seconds.
describe('the line for a menu that takes no press yet', () => {
  const closing = { ...at('playing'), pressing: true }

  it('says with both screens that the menu comes back', () => {
    expect(pickLine('both', closing, true)).toBe(MENU_BACK)
    expect(pickLine('both', at('playing'), true)).toBe('')
    expect(pickLine('both', at('menu', 'turn'), true)).toBe('')
  })

  it('says nothing over the top screen, nor while the game still starts', () => {
    expect(pickLine('top', closing, true)).toBe('')
    expect(pickLine('both', { ...at('entry'), pressing: true }, true)).toBe('')
  })
})

// Scene: the player reloaded Showdown at turn 8 and pressed the button again (#260).
describe('the lines while the game goes to the turn of a late battle', () => {
  it('sends the player to Showdown’s buttons in both views, through each run on the way', () => {
    const words = "Black 2 is catching up. Pick on Showdown's buttons meanwhile."
    for (const phase of ['entry', 'playing'] as const) {
      for (const view of ['top', 'both'] as const) {
        expect(pickLine(view, { ...at(phase), pressing: true, going: 8 }, true)).toBe(words)
      }
    }
  })

  it('offers no pick in the game over one on Showdown', () => {
    expect(aboveLine(OWN_LINE, 'both', true)).toBe(OWN_BELOW)
  })
})

describe('the line above the game', () => {
  // With both screens a pick in the game replaces the one on Showdown. The top screen takes none.
  it('says for a pick on Showdown what the player can do in each view', () => {
    expect(aboveLine(OWN_LINE, 'top')).toBe(OWN_BELOW)
    expect(aboveLine(OWN_LINE, 'both')).toBe(roomWords(OWN_LINE))
  })

  it('stays as it is for every other line', () => {
    for (const line of ['', SENT_LINE]) {
      expect(aboveLine(line, 'top')).toBe(line)
      expect(aboveLine(line, 'both')).toBe(line)
    }
  })
})
