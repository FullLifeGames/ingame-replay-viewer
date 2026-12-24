// The moves of the player's Pokémon in place as Black 2's menu must hold them (#241). A Pokémon that
// copied moves, by Transform, Imposter or Mimic, shows them in Showdown's request, and the game's
// party holds its own. Every slot that both hold alike takes the request's PP by commands, which
// reach the slot's true move too. Every other slot is written into the battle's copy of the Pokémon:
// the surface move with its PP, unlinked from the true one, and the count of moves, as TransformSet
// does it (pokebw2's src/battle/btl_pokeparam.c). No command of ours sets that count. The game drops
// the copy by itself as the Pokémon leaves (Clear_ForSwitch), and the party stays as it is. Pure: no
// Node, no DOM; every number comes from build/gen5/bw2.json.
import type { Protocol } from '@pkmn/protocol'

import type { LiveStart } from './backend/live-replay.ts'
import { gen5Move } from './backend/names.ts'
import { maxPp } from './backend/party-mon.ts'
import { clientOf, frontCount, monIdOf, setupOf } from './backend/slots.ts'
import { fieldOf } from './battle-mons.ts'
import type { BattleNumbers, StructLayout } from './bw2-numbers.ts'
import { moveNum } from './live-round.ts'
import { setPp } from './menu.ts'
import { littleEndian, type MemoryWrite } from './ram-write.ts'
import type { ServerCommand } from './server-cmd.ts'

/** A move by its number, and the most PP it can have. */
interface HeldMove {
  readonly move: number
  readonly maxPp: number
}

/** A Pokémon of the player's in place: its mon ID, its species, and the moves its party holds. */
export interface Front {
  readonly monId: number
  readonly species: string
  readonly held: readonly HeldMove[]
}

/** A move slot as Showdown's request gives it. */
interface CopiedSlot extends HeldMove {
  readonly slot: number
  readonly pp: number
}

/** The slots of a Pokémon that hold other moves than its party, and how many moves it has. */
export interface CopiedMoves {
  readonly monId: number
  readonly species: string
  readonly slots: readonly CopiedSlot[]
  readonly count: number
}

/** What a turn's menu needs of the moves: the PP by commands, a list per move, and the copies. */
export interface MenuMoves {
  readonly pp: readonly (readonly ServerCommand[])[]
  readonly copies: readonly CopiedMoves[]
}

const NO_MOVES: MenuMoves = { pp: [], copies: [] }

/** A slot past the last copied move, as the game empties it. */
const emptied = (slot: number): CopiedSlot => ({ slot, move: 0, pp: 0, maxPp: 0 })

/** The PP Ups of a member that names none, as the party writes it. */
const NO_PP_UPS = 0

/** The player's Pokémon in place, the left one first: `slots` gives the party's start slot of each
 * place now. */
export function frontsOf(
  battle: Pick<BattleNumbers, 'single' | 'double' | 'monIds'>,
  { teams }: Pick<LiveStart, 'teams'>,
  slots: readonly number[],
  doubles: boolean,
): Front[] {
  const setup = setupOf(battle, doubles)
  return slots.slice(0, frontCount(setup)).flatMap((slot) => {
    const mon = teams.parties.near[slot]
    if (mon === undefined) return []
    const held = mon.moves.map((name, i) => ({
      move: gen5Move(name),
      maxPp: maxPp(name, mon.own?.ppUps[i] ?? NO_PP_UPS),
    }))
    return [
      { monId: monIdOf(battle.monIds, clientOf(setup, 'near'), slot), species: mon.species, held },
    ]
  })
}

/** The number of a move that the request lists; throws by name on one that Gen 5 lacks. */
function numberOf(id: string): number {
  const found = moveNum(id)
  if (found === undefined) throw new Error(`no Gen 5 move of the request’s ${id}`)
  return found
}

/** The slots of the Pokémon at `place` with the PP that the request shows: none for a list with no
 * PP, as a lock's or Struggle's. */
function shownSlots(request: Protocol.MoveRequest, place: number): CopiedSlot[] {
  const shown = request.active[place]?.moves ?? []
  return (request.side.pokemon[place]?.moves ?? []).flatMap((id, slot) => {
    const move = numberOf(id)
    const found = shown.find((one) => moveNum(one.id) === move)
    if (found === undefined || !('maxpp' in found)) return []
    return [{ slot, move, pp: found.pp, maxPp: found.maxpp }]
  })
}

/** What the menu needs of the Pokémon `front` at `place`. */
function movesAt(request: Protocol.MoveRequest, front: Front, place: number): MenuMoves {
  const member = request.side.pokemon[place]
  const shown = shownSlots(request, place)
  if (member === undefined || member.fainted || shown.length === 0) return NO_MOVES
  const { monId, species, held } = front
  const count = member.moves.length
  const isKept = ({ slot, move, maxPp: most }: CopiedSlot) =>
    held[slot]?.move === move && held[slot].maxPp === most
  const pp = shown
    .filter(isKept)
    .map(({ slot, pp, maxPp: maxpp }) => setPp({ monId, move: slot }, { pp, maxpp }))
  const past = held.flatMap((_, slot) => (slot < count ? [] : [emptied(slot)]))
  const slots = [...shown.filter((slot) => !isKept(slot)), ...past]
  return { pp, copies: slots.length === 0 ? [] : [{ monId, species, slots, count }] }
}

/** What a turn's menu for `request` needs of the moves of `fronts`, the left one first: nothing for
 * a request for no move and for a fainted Pokémon. */
export function menuMoves(request: Protocol.Request | undefined, fronts: readonly Front[]) {
  if (request?.requestType !== 'move') return NO_MOVES
  const all = fronts.map((front, place) => movesAt(request, front, place))
  return { pp: all.flatMap(({ pp }) => pp), copies: all.flatMap(({ copies }) => copies) }
}

/** The writes that put `copied` into the battle's Pokémon at `address`. Throws where the copy has
 * more moves than the Pokémon has slots. */
export function moveWrites(
  { mon, moveWork }: Pick<BattleNumbers, 'mon' | 'moveWork'>,
  address: number,
  { slots, count, species }: CopiedMoves,
): MemoryWrite[] {
  const moves = fieldOf(mon, 'moves', 'BattleMon')
  if (count * moveWork.size > moves.size) {
    throw new Error(`Black 2 has no room for the moves your ${species} copied`)
  }
  const write = (layout: StructLayout, base: number, field: string, value: number): MemoryWrite => {
    const { offset, size } = fieldOf(layout, field, 'BattleMon')
    return { kind: 'bytes', field, address: base + offset, bytes: littleEndian(value, size, field) }
  }
  return [
    ...slots.flatMap(({ slot, move, pp, maxPp: most }) => {
      const at = address + moves.offset + slot * moveWork.size
      return [
        write(moveWork, at, 'surface.id', move),
        write(moveWork, at, 'surface.pp', pp),
        write(moveWork, at, 'surface.maxPP', most),
        write(moveWork, at, 'linked', 0),
      ]
    }),
    write(mon, address, 'moveCount', count),
  ]
}
