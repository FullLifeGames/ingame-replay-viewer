// The item each of the player's Pokémon held at the battle's first request (#260), from the first
// line of the log that touches it: a request of a later turn no longer lists one that was used up,
// and lists one that came from elsewhere. An item can write a line of its own as it arrives, as Air
// Balloon does, before the line that says where it came from. Where the lines leave the item open it
// throws `FirstUnknownError`.
import { toID } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import type { Player } from '../script/types.ts'
import { FirstUnknownError } from './first-unknown.ts'
import { type Stood, type Walk, whoAt } from './first-walk.ts'

/** The moves that swap two items: a line for the swap, then one for each Pokémon. */
const SWAPS: ReadonlySet<string | undefined> = new Set(['move: Trick', 'move: Switcheroo'])
/** An item's line that shows it where it was. */
const SHOWS = 'ability: Frisk'
/** The ability that hands its item on in a line of the ability's own. */
const GIVES = 'ability: Symbiosis'
/** The lines before which all that a move did stands. */
const ENDS: ReadonlySet<string | undefined> = new Set([
  undefined,
  '',
  'move',
  'switch',
  'drag',
  'turn',
])

/** The Pokémon that an ident names, and the item it held before a line, undefined where that stays
 * open. */
type Held = readonly [ident: string | undefined, item: string | undefined]

const after = (fields: readonly string[], mark: string): string | undefined =>
  fields.find((field) => field.startsWith(mark))?.slice(mark.length)
const sourceOf = (fields: readonly string[]) => after(fields, '[from] ')

const isItem = ([, kind]: readonly string[]): boolean => kind === '-item' || kind === '-enditem'

/** Whether an item's line says that the item came from elsewhere. */
const comes = (fields: readonly string[]): boolean => {
  const source = sourceOf(fields)
  return fields[1] === '-item' && source !== undefined && source !== SHOWS
}

/** The lines after `at` that the same move wrote. */
function rest(lines: readonly Stood[], at: number): readonly Stood[] {
  const end = lines.findIndex(({ fields }, line) => line > at && ENDS.has(fields[1]))
  return lines.slice(at + 1, end === -1 ? undefined : end)
}

/** What the two of the swap at `at` held before it: each one's item stands in the other one's line,
 * or in its own where it got nothing for it. */
function swapped(lines: readonly Stood[], at: number): Held[] {
  const { fields } = lines[at] ?? { fields: [] }
  const halves = rest(lines, at)
    .map((line) => line.fields)
    .filter((half) => isItem(half) && SWAPS.has(sourceOf(half)))
  const [one, other] = halves
  if (one === undefined || other === undefined) {
    return [fields[2], after(fields, '[of] ')].map((ident) => [ident, undefined])
  }
  const before = (own: readonly string[], its: readonly string[]) => {
    if (own[1] === '-enditem') return own[3]
    return its[1] === '-item' ? its[3] : ''
  }
  return [
    [one[2], before(one, other)],
    [other[2], before(other, one)],
  ]
}

/** What the Pokémon that the line at `at` touches held before it. */
function heldBefore(lines: readonly Stood[], at: number): Held[] {
  const { fields } = lines[at] ?? { fields: [] }
  const [, kind, ident, item] = fields
  if (kind === '-activate') {
    if (item === GIVES) return [[ident, fields[4]]]
    return SWAPS.has(item) ? swapped(lines, at) : []
  }
  if (!isItem(fields)) return []
  // The one that gave the item, as by Bestow, has no line of its own.
  if (comes(fields)) {
    return [
      [ident, ''],
      [after(fields, '[of] '), item],
    ]
  }
  const arrives =
    fields.length === 4 &&
    rest(lines, at).some(({ fields: next }) => comes(next) && next[2] === ident && next[3] === item)
  if (!arrives) return [[ident, item]]
  // An item used up in the move that brought one like it: whether it was that one stays open.
  return kind === '-enditem' ? [[ident, undefined]] : []
}

/** The item by its ID, '' for none, of each member whose item a line touched after the first
 * request. */
export function firstItems(
  { after: lines }: Pick<Walk, 'after'>,
  player: Player,
  party: readonly Protocol.Request.Pokemon[],
): ReadonlyMap<number, string> {
  const items = new Map<number, string>()
  lines.forEach((line, at) => {
    for (const [ident, item] of heldBefore(lines, at)) {
      const who = whoAt(line, ident, player)
      if (who === undefined || items.has(who)) continue
      if (item === undefined) throw new FirstUnknownError('item', party[who]?.speciesForme ?? '')
      items.set(who, toID(item))
    }
  })
  return items
}
