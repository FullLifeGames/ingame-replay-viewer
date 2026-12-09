// The table of newer content in Gen 6 to 9 logs (#169) as Markdown: the share Gen 5 content
// covers, a row per replay with its counts by kind, each kind's names by the replays that hold
// them, the newer species past the nickname room, and the replays that do not build. Pure: ids,
// days, @pkmn's names and counts alone, nothing of the numbers.
import type { NewerReplay } from './gen5-newer-count.ts'
import { MECHANICS, NAME_KINDS } from './gen5-newer-kinds.ts'

type Counted = Extract<NewerReplay, { covered: boolean }>
type Refused = Extract<NewerReplay, { refused: string }>

/** A Markdown table row; a `|` in a cell is escaped. */
const row = (...cells: readonly (string | number)[]) =>
  `| ${cells.map((cell) => String(cell).replaceAll('|', '\\|')).join(' | ')} |`

const table = (head: readonly string[], rows: readonly string[]) => [
  row(...head),
  row(...head.map(() => '---')),
  ...rows,
]

const KIND_TITLES = { species: 'Species', move: 'Moves', ability: 'Abilities', item: 'Items' }

const summary = (all: readonly NewerReplay[], counted: readonly Counted[]) => {
  const covered = counted.filter((one) => one.covered).length
  const share = all.length === 0 ? 0 : Math.round((covered / all.length) * 100)
  const refused = all.length - counted.length
  return (
    `${String(all.length)} replays: ${String(covered)} covered by Gen 5 content alone ` +
    `(${String(share)} %), ${String(counted.length - covered)} not covered, ` +
    `${String(refused)} ${refused === 1 ? 'does' : 'do'} not build.`
  )
}

const replayRow = (one: Counted) =>
  row(
    one.id,
    one.format,
    one.date,
    one.covered ? 'yes' : 'no',
    ...NAME_KINDS.map((kind) => one.newer[kind].length),
    one.mechanics.length === 0 ? 'none' : one.mechanics.join(', '),
    one.pastRoom.length,
  )

/** Each name of `lists` by the replays that hold it, the most first, then by name. */
function byReplays(lists: readonly (readonly string[])[]): string[] {
  const counts = new Map<string, number>()
  for (const list of lists) for (const name of list) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([name, replays]) => row(name, replays))
}

/** A section of `title` with its names by replays, or a line that none holds one. */
const section = (title: string, lists: readonly (readonly string[])[]) => {
  const rows = byReplays(lists)
  return [
    '',
    `## ${title}`,
    '',
    ...(rows.length === 0 ? ['None.'] : table(['Name', 'Replays'], rows)),
  ]
}

/** The count's table of `all` as Markdown, ending with a newline. */
export function newerMarkdown(all: readonly NewerReplay[]): string {
  const counted = all.flatMap((one) => ('covered' in one ? [one] : []))
  const refused = all.flatMap((one): Refused[] => ('refused' in one ? [one] : []))
  const head = ['Replay', 'Format', 'Day', 'Covered', ...NAME_KINDS.map((k) => KIND_TITLES[k])]
  const lines = [
    summary(all, counted),
    '',
    ...table([...head, 'Mechanics', 'Past the nickname room'], counted.map(replayRow)),
    ...NAME_KINDS.flatMap((kind) =>
      section(
        KIND_TITLES[kind],
        counted.map((one) => one.newer[kind]),
      ),
    ),
    ...section(
      'Mechanics',
      counted.map((one) => MECHANICS.filter((mechanic) => one.mechanics.includes(mechanic))),
    ),
    ...section(
      'Newer species past the nickname room',
      counted.map((one) => one.pastRoom),
    ),
    '',
    '## Does not build',
    '',
    ...(refused.length === 0
      ? ['None.']
      : table(
          ['Replay', 'Why'],
          refused.map((one) => row(one.id, one.refused)),
        )),
  ]
  return `${lines.join('\n')}\n`
}
