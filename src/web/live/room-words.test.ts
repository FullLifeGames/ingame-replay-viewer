import { describe, expect, it } from 'vitest'

import type { Refusal, SpreadRefusal } from '../../gen5/backend/live-refusal'
import { LiveRefusalError, LiveStopError } from '../../gen5/backend/live-refusal'
import { FirstUnknownError } from '../../live/first-unknown'
import { GameTypeRefusal } from '../../script/errors'
import { NO_PAGE, silentLine } from '../addon/room-frame'
import * as said from '../gen5/live-words'
import * as lines from '../gen5/room-lines'
import * as note from '../gen5/room-note'
import * as shared from '../practice/live-said'
import { ROOM_QUERY } from './room-port'
import { roomWords, wordsHere } from './room-words'

const SPREAD: SpreadRefusal = {
  kind: 'spread',
  who: 'Mew',
  stat: { name: 'Speed', value: 299, level: 100 },
}

const REFUSED: readonly Refusal[] = [
  { kind: 'preview' },
  { kind: 'gen', gen: 9 },
  { kind: 'move', id: 'tackle' },
  SPREAD,
  { kind: 'spread', who: 'Mew', hiddenPower: 'Fire' },
]

const stop = { kind: 'move', move: 'Tackle' } as const

/** Every text among a module's exports, and in the records among them. */
const texts = (from: object): string[] =>
  Object.values(from).flatMap((value: unknown) => {
    if (typeof value === 'string') return [value]
    return typeof value === 'object' && value !== null ? texts(value) : []
  })

/** Every sentence that can reach the room's frame, and those of the two shared lists that cannot. */
const SENTENCES = [
  ...texts(shared),
  shared.SAID.won('Red'),
  ...texts(said),
  ...texts(note),
  ...texts(lines),
  ...REFUSED.map(said.refusedLine),
  said.errorLine(new LiveRefusalError('x', { kind: 'preview' })),
  said.errorLine(new LiveStopError('x', stop)),
  said.errorLine(new LiveStopError('x', { kind: 'slot', slot: 2, game: 'Mew', showdown: 'Muk' })),
  said.errorLine(new GameTypeRefusal(3, 'triples')),
  said.errorLine(new Error('a block changed')),
  said.errorLine(new FirstUnknownError('disguise', 'Zoroark')),
  said.stopLine('the run failed'),
  said.loadFailedLine('The server has no build/gen5/bw2.json'),
  said.refusalLine('wait'),
  said.refusalLine('disabled', 1, true),
  NO_PAGE,
  silentLine('Black 2', 'http://127.0.0.1:5184/live/'),
]

describe('the words of the battle room', () => {
  it('never says “tab” nor names a button that the room lacks', () => {
    expect(SENTENCES.length).toBeGreaterThan(50)
    for (const sentence of SENTENCES) {
      expect(roomWords(sentence), sentence).not.toMatch(/\btab\b|join my battle/i)
    }
  })

  it('says Showdown for the page and Showdown’s view for where the player goes on', () => {
    expect(roomWords(shared.LATE_LINE)).toBe('You picked on Showdown first.')
    expect(roomWords(shared.OWN_LINE)).toBe(
      'You picked on Showdown. Waiting for the other player. A pick here replaces it.',
    )
    expect(roomWords(shared.UNDONE_LINE)).toBe(
      "You took your pick back. Pick again on Showdown's buttons.",
    )
    expect(roomWords(shared.SAID.lost)).toBe('Showdown missed that pick. Pick again in the game.')
    expect(roomWords(said.stopLine('the run failed'))).toBe(
      "Black 2 stopped following this battle. Your picks here no longer reach Showdown. Finish it in Showdown's view. Reason: the run failed.",
    )
    expect(roomWords(said.refusedLine({ kind: 'preview' }))).toBe(
      "Black 2 plays only Gen 5 Random Battles and battles with Team Preview. Play it in Showdown's view.",
    )
  })

  // The line stands for a moment while the page joins, and the player sits in the battle then.
  it('says that the page reads the battle while it has none yet', () => {
    expect(roomWords(shared.SAID.noBattle)).toBe('Reading your battle from Showdown.')
  })

  it('leaves a sentence without the tab as it is, and a player’s name', () => {
    for (const line of ['', shared.LIVE_WAITING, shared.SAID.won('the tab'), shared.SENT_LINE]) {
      expect(roomWords(line)).toBe(line)
    }
  })

  it('speaks so in the frame alone', () => {
    const tab = { location: { search: `?${ROOM_QUERY}` }, parent: {} as unknown }
    const win = {
      ...tab,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }
    expect(wordsHere(win)(shared.LATE_LINE)).toBe('You picked on Showdown first.')
    const own = { ...win, parent: undefined as unknown }
    own.parent = own
    expect(wordsHere(win, () => 'a word of its own')('any line')).toBe('a word of its own')
    expect(wordsHere(own)(shared.LATE_LINE)).toBe(shared.LATE_LINE)
  })

  // Black 2's text box prints it, so it keeps to the letters the line outside has.
  it('keeps the line for the text box short and without an apostrophe', () => {
    const line = roomWords(shared.LATE_LINE)
    expect(line).toMatch(/^[A-Za-z .]+$/)
    expect(line.length).toBeLessThanOrEqual(shared.LATE_LINE.length)
  })
})
