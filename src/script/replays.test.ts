import { describe, expect, it } from 'vitest'

import { buildBattleScript } from './build'
import { NAMED_KINDS } from './census'
import type { BattleScript } from './events'
import { readLines } from './lines'
import { DEVELOPER_WORDS, DOUBLES_REPLAYS, REPLAYS } from './testing'
import type { DroppedLine } from './types'

const replays = [...REPLAYS, ...DOUBLES_REPLAYS].map(({ id, log }) => ({
  id,
  log,
  script: buildBattleScript(log),
}))

/** The lines the events stand at. One line may give several events. */
function ownLines(script: BattleScript): Set<number> {
  return new Set(script.events.map(({ line }) => line))
}

/** The lines the events folded, once per fold, so a line folded twice shows twice. */
function foldedLines(script: BattleScript): number[] {
  return script.events.flatMap((event) => ('folded' in event ? (event.folded ?? []) : []))
}

/** The dropped lines the battle script cannot show: no test replay may hold one (#92). */
function cannotShow(dropped: readonly DroppedLine[]): DroppedLine[] {
  return dropped.filter(({ reason }) => reason === 'unknown' || reason === 'unsupported')
}

function isSorted(numbers: readonly number[]): boolean {
  return numbers.every((value, i) => i === 0 || (numbers[i - 1] ?? value) <= value)
}

/**
 * The battle script as JSON lines: first the header, then the events and the dropped lines,
 * merged in log order, so a snapshot diff reads along the battle log.
 */
function toJsonl(script: BattleScript): string {
  const { gen, format, doubles, teams, preview, sheets, events, dropped } = script
  const rows = [...events, ...dropped].sort((a, b) => a.line - b.line)
  // JSON drops an absent `doubles`, `preview` or `sheets`, so the header of a replay without them
  // stays as it was, and the open team sheets of a replay that shows them are held (#168).
  return [{ gen, format, doubles, teams, preview, sheets }, ...rows]
    .map((row) => `${JSON.stringify(row)}\n`)
    .join('')
}

describe.each(replays)('the battle script of $id', ({ id, log, script }) => {
  it('shows, folds or drops every line exactly once', () => {
    const own = ownLines(script)
    const folded = foldedLines(script)
    const dropped = script.dropped.map(({ line }) => line)
    const indices = readLines(log).map(({ index }) => index)

    expect(new Set(folded).size).toBe(folded.length)
    expect(folded.filter((line) => own.has(line))).toEqual([])
    expect(new Set(dropped).size).toBe(dropped.length)
    expect([...own, ...folded].filter((line) => dropped.includes(line))).toEqual([])
    expect([...own, ...folded, ...dropped].sort((a, b) => a - b)).toEqual(indices)
  })

  it('keeps events and dropped lines in log order', () => {
    expect(isSorted(script.events.map(({ line }) => line))).toBe(true)
    expect(isSorted(script.dropped.map(({ line }) => line))).toBe(true)
  })

  it('has no line it cannot show', () => {
    const failing = cannotShow(script.dropped)

    expect(failing, `lines it cannot show:\n${failing.map(({ text }) => text).join('\n')}`).toEqual(
      [],
    )
  })

  it("names every dropped line's detail in words", () => {
    const details = script.dropped.flatMap(({ detail }) => (detail === undefined ? [] : [detail]))

    expect(details.filter((detail) => DEVELOPER_WORDS.test(detail))).toEqual([])
  })

  it('matches its snapshot', async () => {
    await expect(toJsonl(script)).toMatchFileSnapshot(`./__snapshots__/${id}.jsonl`)
  })
})

describe('a line the battle script cannot show', () => {
  it('fails a test replay also when the named list gives its kind a reason (#86, #92)', () => {
    const swap = '|-swapsideconditions|'
    const { dropped } = buildBattleScript(`|gen|4\n${swap}\n`)
    expect(NAMED_KINDS['|-swapsideconditions|']?.group).toBe('newer generation')
    expect(cannotShow(dropped)).toEqual([
      expect.objectContaining({ text: swap, reason: 'unsupported' }),
    ])
  })

  it('fails a test replay also when its rule cannot show the line (#92, #131)', () => {
    const fieldStart = '|-fieldstart|move: Mud Sport|[of] p1a: Dugtrio'
    const { dropped } = buildBattleScript(`|gen|6\n${fieldStart}\n`)
    expect(NAMED_KINDS['|-fieldstart|']).toBeUndefined()
    expect(cannotShow(dropped)).toEqual([
      expect.objectContaining({ text: fieldStart, reason: 'unsupported' }),
    ])
  })
})
