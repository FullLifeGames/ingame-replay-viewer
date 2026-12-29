import { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import {
  droppedRow,
  type FallbackKind,
  fallbackRow,
  apartSummary,
  leavesNothingOut,
  NOT_SHOWN_WORDS,
  rowParts,
  rowText,
} from './not-shown-list'
import type { DropReason } from '../script/types'

const TRICK_ROOM = {
  line: 18,
  what: NOT_SHOWN_WORDS.dropped.unsupported,
  text: '|-fieldstart|move: Trick Room|[of] p1a: Dugtrio',
  standIn: false,
}

// #90 D6: at 390 px the browser broke a row after the hyphen of "|-fieldstart". The page keeps
// the log line's first field on one line, so a row comes in three parts; the text stays the same.
describe('the parts of a "Not shown" row', () => {
  it("splits off the log line's first field", () => {
    expect(rowParts(TRICK_ROOM)).toEqual({
      head: 'Line 18, a line the viewer cannot show yet: ',
      kind: '|-fieldstart',
      rest: '|move: Trick Room|[of] p1a: Dugtrio',
    })
  })

  it('reads as the row did when joined', () => {
    const { head, kind, rest } = rowParts(TRICK_ROOM)
    expect(head + kind + rest).toBe(rowText(TRICK_ROOM))
    expect(rowText(TRICK_ROOM)).toBe(
      'Line 18, a line the viewer cannot show yet: |-fieldstart|move: Trick Room|[of] p1a: Dugtrio',
    )
  })

  it('takes a log line of one field whole as its first field', () => {
    const row = { line: 12, what: NOT_SHOWN_WORDS.dropped.upkeep, text: '|upkeep', standIn: false }
    expect(rowParts(row)).toEqual({
      head: "Line 12, the server's end-of-turn mark: ",
      kind: '|upkeep',
      rest: '',
    })
  })

  it('has no first field for an empty log line', () => {
    const row = { line: 5, what: NOT_SHOWN_WORDS.dropped.spacer, text: '', standIn: false }
    expect(rowParts(row)).toEqual({
      head: 'Line 5, a line with nothing to show',
      kind: '',
      rest: '',
    })
  })

  it('puts the detail and the stand-in after the first field, without markup', () => {
    const row = {
      line: 9,
      what: NOT_SHOWN_WORDS.dropped.unsupported,
      text: '|raw|<b>x</b>',
      detail: 'a &amp; b',
    }
    expect(rowParts({ ...row, standIn: true })).toEqual({
      head: 'Line 9, a line the viewer cannot show yet, a stand-in shows: ',
      kind: '|raw',
      rest: '| x; a & b',
    })
  })

  // Showdown sends a line without a leading bar as plain text; it has no first field.
  it('has no first field for a line of plain text', () => {
    const row = {
      line: 3,
      what: NOT_SHOWN_WORDS.dropped.unknown,
      text: 'hello|world',
      standIn: false,
    }
    expect(rowParts(row)).toEqual({
      head: 'Line 3, a line the viewer does not know: ',
      kind: '',
      rest: 'hello|world',
    })
  })

  // A replay from elsewhere can hold any first field; one longer than a phone is wide may wrap.
  it('keeps a first field longer than any of the protocol in the rest', () => {
    const text = `|${'x'.repeat(40)}|y`
    const row = { line: 7, what: NOT_SHOWN_WORDS.dropped.unknown, text, standIn: false }
    expect(rowParts(row)).toEqual({
      head: 'Line 7, a line the viewer does not know: ',
      kind: '',
      rest: text,
    })
  })

  // A wider field breaks out of a 390 px phone (#90): 24 fullwidth letters take about 370 px.
  it("keeps a first field one longer than the protocol's longest in the rest", () => {
    const longest = Math.max(
      ...Object.keys(Protocol.ARGS).map((args) => (args.split('|')[1] ?? '').length + 1),
    )
    const text = `|${'\uff37'.repeat(longest)}|x`
    const row = { line: 7, what: NOT_SHOWN_WORDS.dropped.unknown, text, standIn: false }
    expect(rowParts(row)).toEqual({
      head: 'Line 7, a line the viewer does not know: ',
      kind: '',
      rest: text,
    })
  })

  it('keeps every first field of the protocol whole', () => {
    const fields = new Set(Object.keys(Protocol.ARGS).map((args) => `|${args.split('|')[1] ?? ''}`))
    for (const field of fields) {
      const row = {
        line: 1,
        what: NOT_SHOWN_WORDS.dropped.unknown,
        text: `${field}|x`,
        standIn: false,
      }
      expect(rowParts(row).kind).toBe(field)
    }
  })
})

// #133: a visitor reads no code name. The rows and the counts give each dropped line's reason and
// each fallback's kind in plain words, from one table; the head keeps its one number and its one
// colon before the log line.
describe('the words of the "Not shown" list', () => {
  it("names a dropped line's reason and a fallback's kind in the table's words", () => {
    const chat = droppedRow({ line: 0, text: '|j|☆isolatedstar', reason: 'chat' })
    expect(chat.what).toBe('chat, or someone joining or leaving')
    const tera = {
      line: 39,
      kind: 'mechanic',
      detail: 'the game has no Tera type Stellar',
    } as const
    expect(rowText(fallbackRow(tera, '|-terastallize|p1a: Ogerpon|Stellar', false))).toBe(
      'Line 40, an effect the viewer cannot pass to the game: ' +
        '|-terastallize|p1a: Ogerpon|Stellar; ' +
        'the game has no Tera type Stellar',
    )
  })

  // Scene: Black 2 shows a lead's ability as it comes in, which the log never names. The row
  // stays true to the heading "Not shown in the game": the log leaves the ability out.
  it("names a lead's ability that only the game shows by what the log leaves out", () => {
    const pressure = {
      line: 4,
      kind: 'game',
      detail: 'Black 2 shows the Pressure of the far side’s Dusclops as it comes in',
    } as const
    expect(rowText(fallbackRow(pressure, '|switch|p2a: Dusclops|Dusclops, M|100/100', false))).toBe(
      "Line 5, a lead's ability the log leaves out: |switch|p2a: Dusclops|Dusclops, M|100/100; " +
        'Black 2 shows the Pressure of the far side’s Dusclops as it comes in',
    )
  })

  // A new kind fails tsc -b at the table; a kind that reaches the row past the type fails here.
  it('fails by name on a kind with no words', () => {
    const cut = { line: 3, kind: 'cut' as FallbackKind, detail: 'x' }
    expect(() => fallbackRow(cut, '|switch|p1a: X|X|100/100', false)).toThrow(
      'no words for the fallback kind "cut"',
    )
  })

  it('fails by name on a dropped reason with no words', () => {
    const cut = { line: 3, text: '|cut|x', reason: 'cut' as DropReason }
    expect(() => droppedRow(cut)).toThrow('no words for the dropped reason "cut"')
  })

  // The counts group rows by their words, and the head holds the row's one number and one colon.
  it('keeps each entry distinct, without a digit or a colon', () => {
    const words = [
      ...Object.values(NOT_SHOWN_WORDS.dropped),
      ...Object.values(NOT_SHOWN_WORDS.fallback),
    ]
    // W7-55 D1: the 16 reasons of DropReason and the 17 fallback kinds, 8 of Gen 3 and 12 of Gen 5
    // with character, item and avatar in both; #142 brought Gen 5's `name`, #161 `avatar`, #199
    // `disguise`.
    expect(words).toHaveLength(33)
    expect(new Set(words).size).toBe(words.length)
    expect(words.filter((text) => /[\d:]/.test(text))).toEqual([])
    expect(words.filter((text) => !/^[a-z]/.test(text))).toEqual(['Team Preview'])
  })
})

// #204 and #270: seven reasons leave nothing out of the battle: empty lines, time stamps, the
// server's end-of-turn marks, the format and its settings and rules, and Team Preview. Their rows
// stand apart; every other reason and kind keeps its row in the list.
describe('the rows that leave nothing out of the battle', () => {
  const dropped = (reason: DropReason) => droppedRow({ line: 0, text: '|x', reason })
  const APART = ['spacer', 'timestamp', 'upkeep', 'rule', 'metadata', 'preview', 'format'] as const

  it.each(APART)('holds the reason %s', (reason) => {
    expect(leavesNothingOut(dropped(reason))).toBe(true)
  })

  it('holds no other dropped reason', () => {
    const others = (Object.keys(NOT_SHOWN_WORDS.dropped) as DropReason[]).filter(
      (reason) => !(APART as readonly DropReason[]).includes(reason),
    )
    expect(others).toHaveLength(9)
    expect(others.filter((reason) => leavesNothingOut(dropped(reason)))).toEqual([])
  })

  it('holds no fallback of any kind', () => {
    const kinds = Object.keys(NOT_SHOWN_WORDS.fallback) as FallbackKind[]
    const held = kinds.filter((kind) =>
      leavesNothingOut(fallbackRow({ line: 0, kind, detail: 'x' }, '|x', false)),
    )
    expect(held).toEqual([])
  })

  it('names them in the summary, for one line and for more', () => {
    const named =
      "of the battle: empty lines, time stamps, the server's end-of-turn marks, the format and " +
      'its rules, and Team Preview'
    expect(apartSummary(26)).toBe(`26 more log lines leave nothing out ${named}`)
    expect(apartSummary(1)).toBe(`1 more log line leaves nothing out ${named}`)
  })
})
