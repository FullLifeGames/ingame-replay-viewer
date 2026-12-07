// The census table of fetched logs against the Gen 3 stream (#171) as Markdown: the sample per
// generation with its formats, upload days and cut, then each line that is not shown with its
// replays and rows per generation, the highest share first, and the refusals by class. The cut
// is #171's "more than one replay in ten", taken per generation. Pure: counts, line kinds,
// format names and days alone.
import type { CensusGroup, CensusReplay } from './gen3-census-count.ts'

/** A line's count in one generation. */
interface GenCount {
  readonly gen: number
  readonly replays: number
  readonly rows: number
  /** Whether more than one replay in ten of the generation holds it. */
  readonly above: boolean
}

/** One line of the table, with its counts by generation, the oldest first. */
export interface CensusRow {
  readonly group: CensusGroup
  readonly key: string
  readonly gens: readonly GenCount[]
}

type Built = Extract<CensusReplay, { lines: unknown }>
type Refused = Extract<CensusReplay, { refused: unknown }>

/** The generations of `census`, the oldest first. */
const gensOf = (census: readonly CensusReplay[]) =>
  [...new Set(census.map(({ gen }) => gen))].sort((a, b) => a - b)

/** How many replays of `census` are of `gen`. */
const sizeOf = (census: readonly CensusReplay[], gen: number) =>
  census.filter((one) => one.gen === gen).length

/** The share of `replays` in `size`, in per cent to one place. */
const share = (replays: number, size: number) =>
  size === 0 ? 0 : Number(((replays / size) * 100).toFixed(1))

/** The highest share a row reaches in a generation. */
const topShare = (row: CensusRow, census: readonly CensusReplay[]) =>
  Math.max(...row.gens.map(({ gen, replays }) => share(replays, sizeOf(census, gen))))

/** A line's replays, by their index into the census, and its rows in one generation. */
interface Tally {
  readonly ids: Set<number>
  rows: number
}

/** Each line's tally by generation, keyed `group\nkey`. */
function tally(census: readonly CensusReplay[]): Map<string, Map<number, Tally>> {
  const seen = new Map<string, Map<number, Tally>>()
  census.forEach((replay, id) => {
    if (!('lines' in replay)) return
    for (const { group, key } of replay.lines) {
      const byGen = seen.get(`${group}\n${key}`) ?? new Map<number, Tally>()
      const count = byGen.get(replay.gen) ?? { ids: new Set<number>(), rows: 0 }
      count.ids.add(id)
      count.rows += 1
      byGen.set(replay.gen, count)
      seen.set(`${group}\n${key}`, byGen)
    }
  })
  return seen
}

/** The rows by line, the highest share in a generation first, then by group and key. */
export function censusRows(census: readonly CensusReplay[]): CensusRow[] {
  const rows = [...tally(census)].map(([id, byGen]): CensusRow => {
    const [group, key] = id.split('\n') as [CensusGroup, string]
    const gens = [...byGen]
      .sort(([a], [b]) => a - b)
      .map(([gen, { ids, rows: count }]) => ({
        gen,
        replays: ids.size,
        rows: count,
        above: ids.size > sizeOf(census, gen) / 10,
      }))
    return { group, key, gens }
  })
  return rows.sort(
    (a, b) =>
      topShare(b, census) - topShare(a, census) ||
      a.group.localeCompare(b.group) ||
      a.key.localeCompare(b.key),
  )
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

/** The formats of `replays` with their counts, the most first. */
function formatsOf(replays: readonly CensusReplay[]): string {
  const counts = new Map<string, number>()
  for (const { format } of replays) counts.set(format, (counts.get(format) ?? 0) + 1)
  return [...counts]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([format, count]) => `${format} ${String(count)}`)
    .join(', ')
}

/** One generation's row of the sample. */
function sampleRow(census: readonly CensusReplay[], gen: number): string {
  const replays = census.filter((one) => one.gen === gen)
  const days = replays.flatMap(({ date }) => (date === 'unknown' ? [] : [date])).sort()
  const refused = replays.filter((one): one is Refused => 'refused' in one)
  const byDesign = refused.filter((one) => one.byDesign).length
  return row(
    `Gen ${String(gen)}`,
    replays.length,
    formatsOf(replays),
    `${days[0] ?? 'unknown'} to ${days.at(-1) ?? 'unknown'}`,
    replays.length / 10,
    replays.length - refused.length,
    byDesign,
    refused.length - byDesign,
  )
}

/** One line's row: its group, its key, its replays with their share and rows per generation. */
function lineRow(line: CensusRow, census: readonly CensusReplay[], gens: readonly number[]) {
  const counts = gens.flatMap((gen) => {
    const count = line.gens.find((one) => one.gen === gen)
    const replays = count?.replays ?? 0
    return [
      `${String(replays)} (${String(share(replays, sizeOf(census, gen)))} %)`,
      count?.rows ?? 0,
    ]
  })
  const above = line.gens.filter((one) => one.above).map(({ gen }) => `Gen ${String(gen)}`)
  return row(line.group, `\`${line.key}\``, ...counts, above.join(', '))
}

/** The refusals by generation and class, with whether the class refuses by design. */
function refusedRows(census: readonly CensusReplay[]): string[] {
  const counts = new Map<string, number>()
  for (const one of census) {
    if ('refused' in one) {
      const key = row(`Gen ${String(one.gen)}`, one.refused, one.byDesign ? 'yes' : 'no')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  return [...counts].sort().map(([key, count]) => `${key.slice(0, -2)} | ${String(count)} |`)
}

/** The census as Markdown. */
export function censusMarkdown(census: readonly CensusReplay[]): string {
  const gens = gensOf(census)
  const built = census.filter((one): one is Built => 'lines' in one)
  const lineHead = gens.flatMap((gen) => [`Gen ${String(gen)} replays`, `Gen ${String(gen)} rows`])
  return [
    '# The census of the Gen 3 stream',
    '',
    `${String(census.length)} replays; ${String(built.length)} build.`,
    ...table(
      'Sample',
      [
        'Generation',
        'Replays',
        'Formats',
        'Uploaded',
        'One in ten is more than',
        'Build',
        'Refused by design',
        'Throw',
      ],
      gens.map((gen) => sampleRow(census, gen)),
    ),
    ...table(
      'Not shown, by line',
      ['Group', 'Line', ...lineHead, 'Above one in ten'],
      censusRows(census).map((line) => lineRow(line, census, gens)),
    ),
    ...table('Refused', ['Generation', 'Class', 'By design', 'Replays'], refusedRows(census)),
    '',
  ].join('\n')
}
