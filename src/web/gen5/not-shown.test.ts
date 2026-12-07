import { describe, expect, it } from 'vitest'

import JSON_OF from '../../../test/fixtures/replays/gen5ou-2718717830.json'
import GEN4_JSON from '../../../test/fixtures/replays/gen4ou-2719079523.json'
import { plainFallback } from '../../gen5/backend/fallbacks'
import { showsInPlace } from '../../gen5/backend/not-shown'
import { REPLAY_NUMBERS } from '../../gen5/backend/replay.fixtures'
import { unrevealedSetDetail } from '../../script/details-team'
import {
  countText,
  NOT_SHOWN_WORDS,
  notShownCounts,
  notShownHeading,
  rowParts,
  rowText,
} from '../not-shown-list'
import { notShownList, notShownRows } from './not-shown'
import { loadReplay } from './replay-load'

const { replay, lines } = loadReplay(JSON_OF, REPLAY_NUMBERS)
const ROWS = notShownRows(replay, lines)
const SET = NOT_SHOWN_WORDS.fallback.set
const NAME = NOT_SHOWN_WORDS.fallback.name
const AVATAR = NOT_SHOWN_WORDS.fallback.avatar

// Scene: the visitor picks gen5ou-2718717830 and the dump; beside the game the page lists every
// line Black 2 does not show, as the Gen 3 page lists its own: each dropped line and each fallback
// with its line as an editor counts it, the words of its reason or kind and the log line's text.
describe('notShownRows', () => {
  it('gives one row per dropped line and per fallback', () => {
    expect(ROWS).toHaveLength(replay.dropped.length + replay.fallbacks.length)
    for (const { line, reason, text } of replay.dropped) {
      expect(ROWS).toContainEqual(
        expect.objectContaining({ line: line + 1, what: NOT_SHOWN_WORDS.dropped[reason], text }),
      )
    }
    for (const fallback of replay.fallbacks) {
      const { line, kind, detail } = fallback
      expect(ROWS).toContainEqual({
        line: line + 1,
        what: NOT_SHOWN_WORDS.fallback[kind],
        text: lines[line],
        detail,
        standIn: showsInPlace(fallback),
      })
    }
  })

  it('counts lines from 1, gives each the log line’s text and keeps line order', () => {
    expect(ROWS[0]).toEqual({
      line: 1,
      what: 'chat, or someone joining or leaving',
      text: '|j|☆isolatedstar',
      standIn: false,
    })
    expect(ROWS).toContainEqual({
      line: 284,
      what: 'a Pokémon whose moves, item and ability the log never shows',
      text: '|switch|p1a: Tentacruel|Tentacruel, F|100/100',
      detail:
        'the game gives Tentacruel Clear Body, its first ability in Gen 5, and no moves or item',
      standIn: false,
    })
    // Thundurus-Therian shows in its own form since #140, so its switch-in has no row but its
    // name's, which the invented room cuts short (#142).
    expect(ROWS.filter(({ line }) => line === 251).map(({ what }) => what)).toEqual([NAME])
    for (const row of ROWS) expect(row.text).toBe(lines[row.line - 1])
    expect(ROWS.map(({ line }) => line)).toEqual(ROWS.map(({ line }) => line).sort((a, b) => a - b))
  })

  // Scene: Red Card drags Vaporeon out after Tackle. The drag plays with Roar's look in place of
  // its own, and the row says a stand-in shows (#133, D4). Of the replay's rows only the names cut
  // short (#142) and the far trainer's avatar (#161) do.
  it('marks a plain drag, a cut name and an avatar as stand-ins, and no other row of the replay', () => {
    const lines = ['|drag|p1a: Vaporeon|Vaporeon, F|100/100']
    const drag = {
      kind: 'switchIn',
      line: 0,
      who: { side: 'near', index: 0 },
      dragged: true,
      hp: { hp: 100, max: 100 },
    } as const
    const plain = plainFallback(drag, 'Tackle')
    expect(notShownRows({ dropped: [], fallbacks: [plain] }, lines)).toEqual([
      {
        line: 1,
        what: NOT_SHOWN_WORDS.fallback.plain,
        text: lines[0],
        detail: plain.detail,
        standIn: true,
      },
    ])
    expect(notShownRows({ dropped: [], fallbacks: [plain] }, lines).map(rowText)).toEqual([
      "Line 1, a drag's own look, a stand-in shows: " +
        '|drag|p1a: Vaporeon|Vaporeon, F|100/100; ' +
        "a drag after Tackle shows Roar's look in place of its own",
    ])
    const standIns = ROWS.filter(({ standIn }) => standIn)
    expect(new Set(standIns.map(({ what }) => what))).toEqual(new Set([NAME, AVATAR]))
  })

  it('refuses a fallback past the log’s end by its line', () => {
    const past = { ...replay, fallbacks: [{ line: lines.length, kind: 'set', detail: 'x' }] }
    expect(() => notShownRows(past as typeof replay, lines)).toThrow(
      `a fallback points at line ${String(lines.length + 1)}, past the battle log's end`,
    )
  })
})

// Scene: above the rows the page names how many there are and counts them by what happened, in
// the Gen 3 page's words.
describe('notShownList', () => {
  it('gives the heading, the counts and the rows in the Gen 3 page’s words', () => {
    const list = notShownList(ROWS)
    expect(list.heading).toBe(notShownHeading(ROWS.length))
    expect(list.counts).toEqual(notShownCounts(ROWS).map(countText))
    expect(list.rows).toEqual(ROWS.map(rowParts))
  })

  it('counts each dropped reason as the battle script drops it, and the one bare member', () => {
    const counts = notShownCounts(ROWS)
    expect(counts.reduce((sum, { count }) => sum + count, 0)).toBe(ROWS.length)
    const chat = replay.dropped.filter(({ reason }) => reason === 'chat').length
    expect(counts).toContainEqual({ what: NOT_SHOWN_WORDS.dropped.chat, count: chat })
    expect(counts).toContainEqual({ what: SET, count: 1 })
    expect(notShownList(ROWS).counts).toContain(
      'a Pokémon whose moves, item and ability the log never shows (1)',
    )
    expect(counts.map(({ what }) => what)).not.toContain(NOT_SHOWN_WORDS.fallback.form)
  })
})

const GEN4 = loadReplay(GEN4_JSON, REPLAY_NUMBERS)
const GEN4_ROWS = notShownRows(GEN4.replay, GEN4.lines)

// Scene: the visitor picks the Gen 4 replay. Near Aerodactyl comes in and does nothing the log
// shows; the list names it with what Black 2 holds it with, and counts it (#139, D4).
describe('a member whose moves, item and ability the log never shows', () => {
  it('shows as a row of its own and in the counts', () => {
    const aerodactyl = GEN4_ROWS.filter(
      (row) => row.what === SET && row.text.includes('Aerodactyl'),
    )
    expect(aerodactyl).toEqual([
      {
        line: 226,
        what: 'a Pokémon whose moves, item and ability the log never shows',
        text: '|switch|p1a: Aerodactyl|Aerodactyl, M|100/100',
        detail: unrevealedSetDetail('Aerodactyl', { ability: 'Rock Head', gen: 4 }),
        standIn: false,
      },
    ])
    expect(notShownCounts(GEN4_ROWS)).toContainEqual({ what: SET, count: 2 })
    expect(notShownList(GEN4_ROWS).counts).toContain(
      'a Pokémon whose moves, item and ability the log never shows (2)',
    )
  })
})

// Scene: the visitor reads the heading, the counts and each row's detail of both replays. The
// list's own words write one apostrophe, the straight one of the kind words and the counts (#170,
// the tester's point 8); a name a detail quotes keeps its own.
describe("the list's apostrophe", () => {
  it('is the straight one in every word of the list', () => {
    const rows = [...ROWS, ...GEN4_ROWS]
    const { heading, counts } = notShownList(rows)
    const details = rows.flatMap(({ detail }) => (detail === undefined ? [] : [detail]))
    const words = [heading, ...counts, ...details].map((text) => text.replace(/"[^"]*"/g, '""'))
    expect(words.filter((text) => text.includes('\u2019'))).toEqual([])
    expect(words.some((text) => text.includes("'"))).toBe(true)
  })
})
