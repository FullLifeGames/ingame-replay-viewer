// The items that come and go with no line in Showdown's log (#260). Natural Gift uses one up, and a
// Sticky Barb passes to a Pokémon with no item that makes contact with its holder. Up to Gen 7 the
// lines of Team Preview mark who holds an item, which shows either; from Gen 8 on, and in a battle
// without Team Preview, what the Pokémon did and what hit it has to rule both out.
import type { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import type { Player } from '../script/types.ts'
import { FirstUnknownError } from './first-unknown.ts'
import { type Stood, type Walk, whoAt } from './first-walk.ts'

/** A party, its battle's walk and its dex. */
interface Side {
  readonly walk: Walk
  readonly player: Player
  readonly party: readonly Protocol.Request.Pokemon[]
  readonly dex: typeof Dex
}

const PASSES = 'stickybarb'
const USES_UP = 'naturalgift'
/** The last generation whose Team Preview marks who holds an item. */
const LAST_MARKED = 7

/** Whether Team Preview marks the member `who` as one that holds an item; undefined where it does
 * not say so for sure, or where an item was used up before the first request. */
function markOf({ walk, player, party, dex }: Side, who: number): boolean | undefined {
  const baseOf = (details = '') =>
    dex.species.get((details.split(',', 1)[0] ?? '').replace('-*', '')).baseSpecies
  const base = baseOf(party[who]?.details)
  const used = walk.head.some(
    (line) => line.fields[1] === '-enditem' && whoAt(line, line.fields[2], player) === who,
  )
  if (dex.gen > LAST_MARKED || used) return undefined
  const marks = walk.head.flatMap(({ fields: [, kind, side, details, mark] }) =>
    kind === 'poke' && side === player && baseOf(details) === base ? [mark !== ''] : [],
  )
  return new Set(marks).size === 1 ? marks[0] : undefined
}

/** Whether the lines leave open that `who`, which held `item` at the start by the lines about items,
 * got or lost another with no line. */
function leavesOpen({ walk, player, dex }: Side, who: number, item: string): boolean {
  const moves = (line: Stood, does: (byWho: boolean, id: string) => boolean) =>
    line.fields[1] === 'move' &&
    does(whoAt(line, line.fields[2], player) === who, dex.moves.get(line.fields[3] ?? '').id)
  if (item === PASSES) return walk.entries.has(who)
  return walk.after.some((line) =>
    moves(line, (byWho, id) => {
      if (byWho) return id === USES_UP
      const isHit = line.stands.includes(who) && dex.moves.get(id).flags.contact === 1
      return isHit && item === ''
    }),
  )
}

/** Throws where a member can have held another item at the start than `items` say. */
export function noSilentItems(side: Side, items: readonly string[]): void {
  items.forEach((item, who) => {
    const mark = markOf(side, who)
    const open = mark === undefined ? leavesOpen(side, who, item) : mark !== (item !== '')
    if (open) throw new FirstUnknownError('item', side.party[who]?.speciesForme ?? '')
  })
}
