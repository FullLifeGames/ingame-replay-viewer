// The census table of Gen 5 OU replays (#141) as Markdown: the unplayed fallbacks by effect, each
// with its causes, the replays that hold it and its lines, sorted by replays, with its share and a
// mark above one replay in ten (the issue's cut); then the messages, the refusals and every
// replay with its upload day. Pure: counts, ids, days, names and texts alone.
import { UNPLAYED_CAUSES, type UnplayedCause } from '../src/gen5/backend/fallbacks.ts'
import type { CensusMessage, CensusReplay } from './gen5-census-count.ts'

/** One effect of the table. */
export interface EffectRow {
  readonly effect: string
  readonly causes: readonly UnplayedCause[]
  readonly replays: number
  readonly lines: number
  /** Whether more than one replay in ten holds it. */
  readonly above: boolean
}

type Built = Extract<CensusReplay, { unplayed: unknown }>

const built = (census: readonly CensusReplay[]): Built[] =>
  census.flatMap((one) => ('unplayed' in one ? [one] : []))

/** The rows by effect, the most replays first, then the most lines, then by name. */
export function effectRows(census: readonly CensusReplay[]): EffectRow[] {
  const rows = new Map<string, { ids: Set<string>; lines: number; causes: Set<UnplayedCause> }>()
  for (const replay of built(census)) {
    for (const { effect, cause } of replay.unplayed) {
      const row = rows.get(effect) ?? { ids: new Set(), lines: 0, causes: new Set() }
      row.ids.add(replay.id)
      row.lines += 1
      row.causes.add(cause)
      rows.set(effect, row)
    }
  }
  const cut = census.length / 10
  return [...rows]
    .map(([effect, row]) => ({
      effect,
      causes: UNPLAYED_CAUSES.filter((cause) => row.causes.has(cause)),
      replays: row.ids.size,
      lines: row.lines,
      above: row.ids.size > cut,
    }))
    .sort((a, b) => b.replays - a.replays || b.lines - a.lines || a.effect.localeCompare(b.effect))
}

/** A Markdown table row; a `|` in a cell is escaped. */
const row = (...cells: readonly (string | number)[]) =>
  `| ${cells.map((cell) => String(cell).replaceAll('|', '\\|')).join(' | ')} |`

/** A Markdown table: its title, the head, the alignment and the rows. */
const table = (title: string, head: readonly string[], rows: readonly string[]) => [
  '',
  `## ${title}`,
  '',
  row(...head),
  `| ${head.map(() => '---').join(' | ')} |`,
  ...rows,
]

/** The opening lines: the sample, its days and the cut, then how many build. */
function opening(census: readonly CensusReplay[]): string[] {
  const tours = census.filter((one) => one.tournament).length
  const days = census.flatMap((one) => (one.date === 'unknown' ? [] : [one.date])).sort()
  const ok = built(census)
  const holding = ok.filter((one) => one.unplayed.length > 0).length
  return [
    '# The census of Gen 5 OU replays',
    '',
    `${String(census.length)} replays: ${String(tours)} tournament, ${String(census.length - tours)} ladder, uploaded ${days[0] ?? 'unknown'} to ${days.at(-1) ?? 'unknown'}. One replay in ten is more than ${String(census.length / 10)} replays.`,
    '',
    `${String(ok.length)} of ${String(census.length)} build; ${String(holding)} of those hold an event Black 2 does not play yet.`,
  ]
}

/** Each message text with its outcome, the replays that hold it and its lines. */
function messageRows(census: readonly CensusReplay[]): string[] {
  const texts = new Map<string, { message: CensusMessage; ids: Set<string>; lines: number }>()
  for (const replay of built(census)) {
    for (const message of replay.messages) {
      const key = `${message.text}\n${message.outcome}`
      const seen = texts.get(key) ?? { message, ids: new Set(), lines: 0 }
      seen.ids.add(replay.id)
      seen.lines += 1
      texts.set(key, seen)
    }
  }
  return [...texts.values()]
    .sort((a, b) => b.ids.size - a.ids.size || b.lines - a.lines)
    .map(({ message, ids, lines }) => row(ids.size, lines, `\`${message.text}\``, message.outcome))
}

/** The census as Markdown. */
export function censusMarkdown(census: readonly CensusReplay[]): string {
  const share = (replays: number) => `${String(Math.round((replays / census.length) * 100))} %`
  const effects = effectRows(census).map((one) =>
    row(
      one.replays,
      one.lines,
      share(one.replays),
      one.above ? 'yes' : 'no',
      one.effect,
      one.causes.join(', '),
    ),
  )
  const refused = census.flatMap((one) => ('refused' in one ? [row(one.id, one.refused)] : []))
  const replays = census.map((one) =>
    row(
      one.id,
      one.date,
      one.tournament ? 'tournament' : 'ladder',
      'unplayed' in one ? one.unplayed.length : 'refused',
    ),
  )
  return [
    ...opening(census),
    ...table(
      'Unplayed, by effect',
      ['Replays', 'Lines', 'Share', 'Above one in ten', 'Effect', 'Causes'],
      effects,
    ),
    ...table('Messages', ['Replays', 'Lines', 'Text', 'Outcome'], messageRows(census)),
    ...table('Refused', ['Replay', 'Reason'], refused),
    ...table('Replays', ['Replay', 'Uploaded', 'Kind', 'Unplayed'], replays),
    '',
  ].join('\n')
}
