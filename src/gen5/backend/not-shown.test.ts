import { describe, expect, it } from 'vitest'

import { unplayedDetail } from '../../script/details.ts'
import type { Gen5Fallback } from './fallbacks.ts'
import { notShown, showsInPlace } from './not-shown.ts'
import { printedPages } from './printed.ts'
import { REPLAY_NUMBERS } from './replay.fixtures.ts'

// Scene: a run's log and the replay spec list what of a replay the game does not show, counted
// by the fallback's kind, then by the event's kind.
describe('notShown', () => {
  it('counts each fallback by kind, then by event, and the party’s under party', () => {
    const fallbacks: Gen5Fallback[] = [
      { line: 3, kind: 'moves', detail: 'Protect past the four moves Scizor holds' },
      { line: 4, kind: 'character', detail: 'é shows as ?' },
      {
        line: 10,
        kind: 'unplayed',
        event: 'hitCount',
        cause: 'a kind it does not play',
        detail: unplayedDetail('kind', undefined),
      },
      {
        line: 11,
        kind: 'unplayed',
        event: 'hitCount',
        cause: 'a kind it does not play',
        detail: unplayedDetail('kind', undefined),
      },
      {
        line: 12,
        kind: 'unplayed',
        event: 'ohko',
        cause: 'a kind it does not play',
        detail: unplayedDetail('kind', undefined),
      },
      { line: 13, kind: 'line', event: 'message', detail: 'Black 2 has no such line' },
      {
        line: 14,
        kind: 'plain',
        event: 'switchIn',
        detail: "a drag after Close Combat shows Roar's look in place of its own",
      },
    ]
    expect(notShown(fallbacks)).toEqual({
      moves: { party: 1 },
      character: { party: 1 },
      unplayed: { hitCount: 2, ohko: 1 },
      line: { message: 1 },
      plain: { switchIn: 1 },
    })
  })

  it('gives an empty list for a replay the game shows whole', () => {
    expect(notShown([])).toEqual({})
  })

  // Scene: the forfeit line "Tester☆ forfeited." prints in the text box with "?" for "☆". The
  // run's log counts that character under the printed line, not under the party's names (#133).
  it('counts a printed line’s character under printed', () => {
    const { fallbacks } = printedPages('Tester☆ forfeited.', 3, REPLAY_NUMBERS)
    expect(fallbacks.map(({ kind }) => kind)).toEqual(['character'])
    expect(notShown(fallbacks)).toEqual({ character: { printed: 1 } })
  })
})

/** Whether a stand-in shows for each Gen 5 kind; a new kind fails `tsc -b` here until it is named. */
const STAND_IN: Record<Gen5Fallback['kind'], boolean> = {
  character: true,
  plain: true,
  moves: false,
  game: false,
  item: false,
  set: false,
  team: false,
  name: true,
  avatar: true,
  disguise: true,
  unplayed: false,
  line: false,
}

const OF_EVENT: ReadonlySet<Gen5Fallback['kind']> = new Set([
  'unplayed',
  'line',
  'plain',
  'disguise',
])

/** One invented fallback of `kind`. */
const fallbackOf = (kind: Gen5Fallback['kind']): Gen5Fallback =>
  OF_EVENT.has(kind)
    ? { line: 5, kind, event: 'switchIn', cause: 'no sequence', detail: 'x' }
    : ({ line: 5, kind, detail: 'x' } as Gen5Fallback)

// Scene: on the Gen 5 page a name shows "?" for "☆", a name past its room shows cut short (#142),
// a drag that no move of the log forces plays as a plain one, and the Youngster stands in for an
// avatar that spells no class (#161). In each the game shows something in place of what the log
// holds, so the row says a stand-in shows; every other kind shows nothing in its place (#133, D4).
describe('showsInPlace', () => {
  it("shows a stand-in for a character, a cut name, a drag's look and an avatar alone", () => {
    const kinds = Object.keys(STAND_IN) as Gen5Fallback['kind'][]
    expect(kinds.filter((kind) => showsInPlace(fallbackOf(kind)) !== STAND_IN[kind])).toEqual([])
  })
})
