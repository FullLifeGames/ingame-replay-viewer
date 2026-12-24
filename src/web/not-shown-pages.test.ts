import { beforeAll, describe, expect, it } from 'vitest'

import PRINTED_JSON from '../../test/fixtures/replays/gen5ou-2718717830.json'
import { showsInPlace as gen3ShowsInPlace } from '../gen3/fallbacks'
import { type Gen5Fallback, plainFallback } from '../gen5/backend/fallbacks'
import { showsInPlace as gen5ShowsInPlace } from '../gen5/backend/not-shown'
import type { Gen5Replay } from '../gen5/backend/replay'
import { REPLAY_NUMBERS } from '../gen5/backend/replay.fixtures'
import { readReplay } from '../script/replay'
import type { DroppedLine, Player } from '../script/types'
import GEN5_PAGE from './gen5/index.html?raw'
import { notShownRows } from './gen5/not-shown'
import { notShownList } from './not-shown-parts'
import EMULATOR_PAGE from './emulator.html?raw'
import { loadReplay } from './gen5/replay-load'
import { GEN5_REPLAYS } from './gen5/replays'
import VIEWER_PAGE from './index.html?raw'
import {
  type FallbackKind,
  holdsNothing,
  NOT_SHOWN_WORDS,
  notShownHeading,
  type NotShownRow,
  rowParts,
} from './not-shown-list'
import { EXAMPLE_REPLAYS, type TestReplay } from './replays'
import { notShown, streamOfLoaded } from './stream'

// Building every list of a side takes about 4 s alone; under the check's load it ran past vitest's
// 5 s before (W7-29, W7-30), so the lists get a limit of their own.
const LISTS_LIMIT = 60_000

/** What a row should say of its line: its number, its words and whether a stand-in shows. */
interface Mark {
  readonly line: number
  readonly what: string
  readonly standIn: boolean
}

/** A replay's "Not shown" rows on one side, with the reasons and kinds its backend gave and the
 * mark the side's rule gives each dropped line and fallback. */
interface Listed {
  readonly rows: readonly NotShownRow[]
  /** The battle log's lines, from its first at index 0. */
  readonly lines: readonly string[]
  readonly reasons: readonly string[]
  readonly kinds: readonly string[]
  readonly marks: readonly Mark[]
}

interface Side {
  readonly name: string
  /** The HTML of each page that shows the side's list. */
  readonly pages: readonly string[]
  readonly replays: readonly TestReplay[]
  readonly listOf: (json: unknown, near?: Player) => Listed
  /** A list with a row that the side's rule shows in place, which no test replay may hold. */
  readonly standInScene: () => Listed
}

/** The marks of `dropped` and of `fallbacks` by the side's rule `standIn`. */
function marksOf<F extends { readonly line: number; readonly kind: FallbackKind }>(
  dropped: readonly DroppedLine[],
  fallbacks: readonly F[],
  standIn: (fallback: F) => boolean,
): Mark[] {
  return [
    ...dropped.map(({ line, reason }) => ({
      line: line + 1,
      what: NOT_SHOWN_WORDS.dropped[reason],
      standIn: false,
    })),
    ...fallbacks.map((fallback) => ({
      line: fallback.line + 1,
      what: NOT_SHOWN_WORDS.fallback[fallback.kind],
      standIn: standIn(fallback),
    })),
  ]
}

function gen3List(json: unknown, near: Player = 'p1'): Listed {
  const { replay, stream } = streamOfLoaded(readReplay(json), near)
  return {
    rows: notShown(replay, stream),
    lines: replay.log.split('\n'),
    reasons: stream.dropped.map(({ reason }) => reason),
    kinds: stream.fallbacks.map(({ kind }) => kind),
    marks: marksOf(stream.dropped, stream.fallbacks, gen3ShowsInPlace),
  }
}

function gen5Listed(replay: Pick<Gen5Replay, 'dropped' | 'fallbacks'>, lines: readonly string[]) {
  return {
    rows: notShownRows(replay, lines),
    lines,
    reasons: replay.dropped.map(({ reason }) => reason),
    kinds: replay.fallbacks.map(({ kind }) => kind),
    marks: marksOf<Gen5Fallback>(replay.dropped, replay.fallbacks, gen5ShowsInPlace),
  }
}

function gen5List(json: unknown, near: Player = 'p1'): Listed {
  const { replay, lines } = loadReplay(json, REPLAY_NUMBERS, near)
  return gen5Listed(replay, lines)
}

/** gen5ou-2718717830 with a forfeit line before its win, whose "☆" neither game's font holds. */
const PRINTED = {
  ...PRINTED_JSON,
  log: PRINTED_JSON.log.replace(/\n\|win\|/, '\n|-message|Tester☆ forfeited.\n|win|'),
}

/** The printed line's number, counted from 1. */
const PRINTED_LINE = PRINTED.log.split('\n').indexOf('|-message|Tester☆ forfeited.') + 1

/** An invented drag by Red Card after Tackle, which plays with Roar's look on the Gen 5 page. */
function plainScene(): Listed {
  const lines = ['|drag|p1a: Vaporeon|Vaporeon, F|100/100']
  const drag = {
    kind: 'switchIn',
    line: 0,
    who: { side: 'near', index: 0 },
    dragged: true,
    hp: { hp: 100, max: 100 },
  } as const
  const plain = plainFallback(drag, 'Tackle')
  return gen5Listed({ dropped: [], fallbacks: [plain] }, lines)
}

const SIDES: readonly Side[] = [
  {
    name: 'the Gen 3 pages',
    pages: [VIEWER_PAGE, EMULATOR_PAGE],
    replays: EXAMPLE_REPLAYS,
    listOf: gen3List,
    standInScene: () => gen3List(PRINTED),
  },
  {
    name: 'the Gen 5 page',
    pages: [GEN5_PAGE],
    replays: GEN5_REPLAYS,
    listOf: gen5List,
    standInScene: plainScene,
  },
]

const WORDS = new Set<string>([
  ...Object.values(NOT_SHOWN_WORDS.dropped),
  ...Object.values(NOT_SHOWN_WORDS.fallback),
])

/** A row's head: its line, its words, the stand-in mark if any, and the colon before the log line. */
const HEAD = /^Line \d+, (.+?)(?:, a stand-in shows)?(?:: )?$/

const unique = (texts: readonly string[]): string[] => [...new Set(texts)]

const STAND_IN = ', a stand-in shows'

/** `marks` as one sorted list of texts, so that two lists compare whatever the order in a line. */
const sorted = (marks: readonly Mark[]): string[] =>
  marks.map(({ line, what, standIn }) => `${String(line)} ${what}${standIn ? STAND_IN : ''}`).sort()

/** The marks the rows show: the number, the words and the stand-in mark of each row's head. */
const shownMarks = (rows: readonly NotShownRow[]): Mark[] =>
  rows.map((row) => ({
    line: row.line,
    what: row.what,
    standIn: rowParts(row).head.includes(STAND_IN),
  }))

// Scene: a visitor picks any test replay on either page and reads its "Not shown" list. Each row
// says in plain words what the game leaves out, and no row shows a reason's or a kind's code name
// (#133).
describe.each(SIDES)('the "Not shown" rows of $name', ({ replays, listOf, standInScene }) => {
  let lists: Listed[] = []

  beforeAll(async () => {
    lists = (await Promise.all(replays.map(({ load }) => load()))).map((json) => listOf(json))
  }, LISTS_LIMIT)

  it("give every reason and kind of the side's test replays words", () => {
    const missing = lists.flatMap(({ reasons, kinds }) => [
      ...reasons
        .filter((reason) => !Object.hasOwn(NOT_SHOWN_WORDS.dropped, reason))
        .map((reason) => `the reason ${reason}`),
      ...kinds
        .filter((kind) => !Object.hasOwn(NOT_SHOWN_WORDS.fallback, kind))
        .map((kind) => `the kind ${kind}`),
    ])
    expect(unique(missing)).toEqual([])
  })

  it("head each row with its line and the table's words alone", () => {
    const heads = lists.flatMap(({ rows }) => rows.map((row) => rowParts(row).head))
    const wrong = heads.filter((head) => {
      const words = HEAD.exec(head)?.[1]
      return words === undefined || !WORDS.has(words) || /dropped:|fallback:/.test(head)
    })
    expect(unique(wrong.map((head) => head.replace(/\d+/, 'N')))).toEqual([])
  })

  // Scene: the game shows something in place of what the log holds, a "?" for a character or
  // Roar's look for a drag by Red Card. That row says a stand-in shows, and no other row does
  // (#133).
  it("mark a stand-in where the side's rule shows one in place, and nowhere else", () => {
    const scene = standInScene()
    expect(scene.marks.filter(({ standIn }) => standIn)).not.toEqual([])
    for (const { rows, marks } of [...lists, scene]) {
      expect(sorted(shownMarks(rows))).toEqual(sorted(marks))
    }
  })

  // Scene: a player forfeits as "Tester☆". The forfeit line prints in the text box with "?" for
  // "☆", so its row sits at the printed line, names the character and says a stand-in shows.
  it("list a printed line's character at the printed line, as a stand-in", () => {
    const { rows } = listOf(PRINTED)
    const at = rows.filter(({ line }) => line === PRINTED_LINE)
    expect(at.map((row) => rowParts(row).head)).toEqual([
      `Line ${String(PRINTED_LINE)}, ${NOT_SHOWN_WORDS.fallback.character}${STAND_IN}: `,
    ])
  })

  // Scene: a visitor reads "Line 284" in a row and finds line 284 of the battle log, counted from
  // 1 as an editor counts it, and no other number in the row's head (#133).
  it('give each row one number, its log line counted from 1', () => {
    const wrong = lists.flatMap(({ rows, lines }) =>
      rows
        .filter((row) => {
          const digits = rowParts(row).head.match(/\d+/g) ?? []
          return digits.join() !== String(row.line) || lines[row.line - 1] !== row.text
        })
        .map((row) => rowParts(row).head),
    )
    expect(wrong).toEqual([])
  })
})

// Scene: on the Gen 5 page a trainer's name holds more characters than the game's room for it, so
// the battle shows it cut short. Its row sits at the trainer's |player| line, says a stand-in
// shows and names the name as the game shows it (#142, plan D11). The invented room holds five.
describe('the "Not shown" row of a cut name on the Gen 5 page', () => {
  it('sits at the trainer’s line, as a stand-in, with the name as shown', () => {
    const { rows, lines } = gen5List(PRINTED_JSON)
    const line = lines.findIndex((text) => text.startsWith('|player|p1|isolatedstar')) + 1
    const cut = rows.filter((row) => row.what === NOT_SHOWN_WORDS.fallback.name)
    expect(cut.filter((row) => row.line === line).map((row) => rowParts(row))).toEqual([
      {
        head: `Line ${String(line)}, ${NOT_SHOWN_WORDS.fallback.name}${STAND_IN}: `,
        kind: '|player',
        rest: `${lines[line - 1]?.slice('|player'.length) ?? ''}; the trainer's name "isolatedstar" shows as "isola" when a Pokémon goes back to the trainer`,
      },
    ])
  })
})

// Scene: the same rows on a page. A numbered list would put its own counter before "Line N", so
// each page that shows the side's list holds a bulleted one (#133).
describe.each(SIDES)('the "Not shown" list of $name', ({ pages }) => {
  it('is a bulleted list, with no counter beside the line number', () => {
    for (const html of pages) {
      expect(html).toContain('<ul id="not-shown-rows"></ul>')
      expect(html).not.toContain('<ol id="not-shown-rows">')
    }
  })

  // Tester finding 4 (W7-59): with bullets on both lists, "the battle's format and settings (3)"
  // read as the first row. The counts drop their bullets and keep a gap before the rows.
  it('sets the counts apart from the rows: no bullets, and a gap before the rows', () => {
    for (const html of pages) {
      const rule = /#not-shown-counts \{([^}]*)\}/.exec(html)?.[1] ?? ''
      expect(rule).toContain('list-style: none;')
      expect(rule).toMatch(/margin-bottom: [\d.]+em;/)
      expect(html).not.toMatch(/#not-shown-rows \{[^}]*list-style/)
    }
  })
})

// Scene: a visitor reads the list under either player's view on any of the three pages: the rows
// with something to show stand open, the empty lines, time stamps and end-of-turn marks in a
// closed part, and no line of the list is in neither or in both (#229).
describe.each(SIDES)('the two parts of the list of $name', ({ pages, replays, listOf }) => {
  it(
    'hold each row once, in line order, from either side of every test replay',
    async () => {
      for (const { load } of replays) {
        const json = await load()
        for (const near of ['p1', 'p2'] as const) {
          const { rows } = listOf(json, near)
          const list = notShownList(rows)
          const apart = list.apart?.rows ?? []
          expect(list.rows).toEqual(rows.filter((row) => !holdsNothing(row)).map(rowParts))
          expect(apart).toEqual(rows.filter(holdsNothing).map(rowParts))
          expect(list.rows.length + apart.length).toBe(rows.length)
          expect(list.heading).toBe(notShownHeading(list.rows.length))
        }
      }
    },
    LISTS_LIMIT,
  )

  it('stand on each page: the rows, then the closed part with its summary, counts and rows', () => {
    for (const html of pages) {
      expect(html).toMatch(
        /<ul id="not-shown-rows"><\/ul>\s*<details id="not-shown-apart" hidden>\s*<summary id="not-shown-apart-summary"><\/summary>\s*<ul id="not-shown-apart-counts"><\/ul>\s*<ul id="not-shown-apart-rows"><\/ul>\s*<\/details>/,
      )
      expect(html).toMatch(/#not-shown-apart-counts \{[^}]*list-style: none;/)
      expect(html).toMatch(/#not-shown-apart-rows li[^{]*\{\s*overflow-wrap: anywhere;/)
      expect(html).toMatch(/#not-shown-apart-rows \.log-kind[^{]*\{\s*white-space: nowrap;/)
    }
  })
})
