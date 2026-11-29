import { beforeAll, describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../gen5/backend/replay.fixtures'
import { notShownRows } from './gen5/not-shown'
import { loadReplay } from './gen5/replay-load'
import { GEN5_REPLAYS } from './gen5/replays'
import { NOT_SHOWN_WORDS, type NotShownRow, rowParts } from './not-shown-list'
import { type TestReplay, TEST_REPLAYS } from './replays'
import { notShown, streamOfReplay } from './stream'

// Building every list of a side takes about 4 s alone; under the check's load it ran past vitest's
// 5 s before (W7-29, W7-30), so the lists get a limit of their own.
const LISTS_LIMIT = 60_000

/** A replay's "Not shown" rows on one side, with the reasons and kinds its backend gave. */
interface Listed {
  readonly rows: readonly NotShownRow[]
  readonly reasons: readonly string[]
  readonly kinds: readonly string[]
}

interface Side {
  readonly name: string
  readonly replays: readonly TestReplay[]
  readonly listOf: (json: unknown) => Listed
}

function gen3List(json: unknown): Listed {
  const { replay, stream } = streamOfReplay(json)
  return {
    rows: notShown(replay, stream),
    reasons: stream.dropped.map(({ reason }) => reason),
    kinds: stream.fallbacks.map(({ kind }) => kind),
  }
}

function gen5List(json: unknown): Listed {
  const { replay, lines } = loadReplay(json, REPLAY_NUMBERS)
  return {
    rows: notShownRows(replay, lines),
    reasons: replay.dropped.map(({ reason }) => reason),
    kinds: replay.fallbacks.map(({ kind }) => kind),
  }
}

const SIDES: readonly Side[] = [
  { name: 'the Gen 3 pages', replays: TEST_REPLAYS, listOf: gen3List },
  { name: 'the Gen 5 page', replays: GEN5_REPLAYS, listOf: gen5List },
]

const WORDS = new Set<string>([
  ...Object.values(NOT_SHOWN_WORDS.dropped),
  ...Object.values(NOT_SHOWN_WORDS.fallback),
])

/** A row's head: its line, its words, the stand-in mark if any, and the colon before the log line. */
const HEAD = /^Line \d+, (.+?)(?:, a stand-in shows)?(?:: )?$/

const unique = (texts: readonly string[]): string[] => [...new Set(texts)]

// Scene: a visitor picks any test replay on either page and reads its "Not shown" list. Each row
// says in plain words what the game leaves out, and no row shows a reason's or a kind's code name
// (#133).
describe.each(SIDES)('the "Not shown" rows of $name', ({ replays, listOf }) => {
  let lists: Listed[] = []

  beforeAll(async () => {
    lists = (await Promise.all(replays.map(({ load }) => load()))).map(listOf)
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
})
