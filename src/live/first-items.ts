// The item each of the player's Pokémon held at the battle's first request (#260), from the first
// line of the log that touches it: a request of a later turn no longer lists one that was used up,
// and lists one that came from elsewhere.
import { toID } from '@pkmn/dex'

import type { Player } from '../script/types.ts'
import { type Stood, type Walk, whoAt } from './first-walk.ts'

/** The moves that swap two items, a line for each. */
const SWAPS: ReadonlySet<string | undefined> = new Set(['move: Trick', 'move: Switcheroo'])
/** An item's line that shows it where it was. */
const SHOWS = 'ability: Frisk'

const after = (fields: readonly string[], mark: string): string | undefined =>
  fields.find((field) => field.startsWith(mark))?.slice(mark.length)
const sourceOf = (fields: readonly string[]) => after(fields, '[from] ')

const isItem = ([, kind]: readonly string[]): boolean => kind === '-item' || kind === '-enditem'

/** What the one that got an item by a swap held before: the item in the other one's line, or none
 * where the other one got nothing. */
function swappedFor(lines: readonly Stood[], at: number): string {
  const isOther = (line: Stood | undefined): line is Stood =>
    line !== undefined && isItem(line.fields) && SWAPS.has(sourceOf(line.fields))
  const other = [lines[at + 1], lines[at - 1]].find(isOther)
  return other?.fields[1] === '-item' ? (other.fields[3] ?? '') : ''
}

/** What the Pokémon of an item's line held before it. */
function heldBefore(lines: readonly Stood[], at: number): string {
  const [, kind, , item = ''] = lines[at]?.fields ?? []
  const source = sourceOf(lines[at]?.fields ?? [])
  if (kind === '-enditem' || source === undefined || source === SHOWS) return item
  return SWAPS.has(source) ? swappedFor(lines, at) : ''
}

/** The item by its ID, '' for none, of each member whose item a line touched after the first
 * request. */
export function firstItems({ after: lines }: Pick<Walk, 'after'>, player: Player) {
  const items = new Map<number, string>()
  const note = (who: number | undefined, item: string) => {
    if (who !== undefined && !items.has(who)) items.set(who, toID(item))
  }
  lines.forEach((line, at) => {
    const { fields } = line
    if (!isItem(fields)) return
    note(whoAt(line, fields[2], player), heldBefore(lines, at))
    // The one that gave the item, as by Bestow, has no line of its own.
    if (fields[1] !== '-item' || sourceOf(fields) === SHOWS) return
    note(whoAt(line, after(fields, '[of] '), player), fields[3] ?? '')
  })
  return items
}
