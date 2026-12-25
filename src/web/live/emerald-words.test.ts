import { describe, expect, it } from 'vitest'

import { GameTypeRefusal } from '../../script/errors'
import { LiveChangedError, LiveStopError } from '../../gen3/live-stop'
import { fitCharset } from '../../gen3/text/charset'
import { SAID } from '../practice/live-said'
import { addonLine, BAG_LINE, errorLine, RUN_LINE } from './emerald-words'

// Scene: Emerald prints each of these lines in its text box, where a character outside the game's
// charset would show as a question mark.
describe('the lines Emerald prints (#193)', () => {
  it('hold to the charset of the game', () => {
    const refusals = [...Object.keys(SAID.refusals), 'lost', 'something new'].map(addonLine)
    for (const line of [BAG_LINE, RUN_LINE, ...Object.values(SAID.reasons), ...refusals]) {
      expect(line).not.toBe('')
      expect(fitCharset(line)).toEqual({ text: line })
    }
  })

  it('say a refusal of the add-on in its own words', () => {
    expect(addonLine('kind')).toBe(SAID.refusals.kind)
    expect(addonLine('lost')).toBe(SAID.lost)
  })
})

describe('the status line after an error (#193)', () => {
  it('names the stop and sends the player to the Showdown tab', () => {
    const changed = new LiveChangedError({ number: 4, op: 'move', gone: false })
    expect(errorLine(changed, true)).toBe(
      'Emerald stopped following this battle. The log changed instruction 4 (move) after the game played it. Finish it in your Showdown tab.',
    )
    const party = new LiveStopError({ game: 'Mewtwo', showdown: 'Snorlax' })
    expect(errorLine(party, true)).toContain('Showdown holds Snorlax at that place. Finish')
  })

  it('makes a sentence of an error that is none', () => {
    expect(errorLine(new Error('line 7: the client lost count'), true)).toBe(
      'Emerald stopped following this battle. Line 7: the client lost count. Finish it in your Showdown tab.',
    )
  })

  // Scene: a multi or free-for-all battle, which the battle script itself refuses.
  it('refuses a game type the battle script does not read', () => {
    expect(errorLine(new GameTypeRefusal(3, 'multi'), false)).toBe(
      'Emerald plays single and double battles live, and this one is of the type multi. Play it in your Showdown tab.',
    )
  })
})
