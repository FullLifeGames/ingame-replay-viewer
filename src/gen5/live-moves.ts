// The moves of the player's Pokémon in place as Black 2's menu must hold them (#241). A Pokémon
// that copied moves, by Transform, Imposter or Mimic, shows them in Showdown's request, and the
// game's party holds its own. Every slot that both hold alike takes the request's PP by commands,
// which reach the slot's true move too. Every other slot is written into the battle's copy of the
// Pokémon: the surface move with its PP, unlinked from the true one, and the count of moves, as
// TransformSet does it (pokebw2's src/battle/btl_pokeparam.c). The game drops the copy by itself as
// the Pokémon leaves (Clear_ForSwitch), and the party stays as it is.
// A Pokémon that transformed since it came in gets every slot written at every menu, none linked to
// its own (#262): the client's Transform copies the moves it knows of the target, and the log may
// have shown none of them. A list with no PP, as a lock's, takes them from the log: the most of a
// copied move less each use, where a foe's Pressure is not counted. A list of Struggle alone takes
// no PP at all, so the game picks Struggle by itself.
// A Pokémon with Imposter that did not transform gets every slot written too, whatever the game's
// own entry left in them. A slot that holds the party's move stays linked to the true one there,
// which then takes the PP.
// Pure: no Node, no DOM; every number comes from build/gen5/bw2.json.
import type { Protocol } from '@pkmn/protocol'

import type { LiveStart } from './backend/live-replay.ts'
import { gen5Move, nameOfNumber } from './backend/names.ts'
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
  /** The move whose PP are gone where the request lists Struggle alone (live-locks.ts). */
  readonly dry?: number | undefined
  /** The copied moves that it selected since it transformed; none where it holds its own moves. */
  readonly copied?: readonly number[] | undefined
}

/** A move slot as Showdown's request gives it. */
interface CopiedSlot extends HeldMove {
  readonly slot: number
  readonly pp: number
  /** The party's own move, which the write leaves linked to the true one. */
  readonly own?: true
}

/** The slots of a Pokémon that hold other moves than its party, and how many moves it has. */
export interface CopiedMoves {
  readonly monId: number
  readonly species: string
  readonly slots: readonly CopiedSlot[]
  readonly count: number
  /** Every slot gets written: the ones past `count` too, up to the Pokémon's room. */
  readonly all?: true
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
    const monId = monIdOf(battle.monIds, clientOf(setup, 'near'), slot)
    return [{ monId, species: mon.species, held }]
  })
}

/** The number of a move that the request lists; throws by name on one that Gen 5 lacks. */
function numberOf(id: string): number {
  const found = moveNum(id)
  if (found === undefined) throw new Error(`no Gen 5 move of the request’s ${id}`)
  return found
}

/** The most PP Ups a move takes. */
const MOST_PP_UPS = 3

/** Whether the request lists Struggle alone for a Pokémon in place. */
export function isStruggle(listed: readonly { readonly id: string }[]): boolean {
  const [only, another] = listed
  return only !== undefined && another === undefined && moveNum(only.id) === gen5Move('Struggle')
}

/** The commands that leave the dry move of `front`, whose list is `moves`, with no PP: Struggle's
 * list carries none, and the game picks Struggle by itself once nothing is left to select. */
function drained(moves: readonly string[], { monId, dry }: Front): MenuMoves {
  const slot = moves.findIndex((id) => moveNum(id) === dry)
  const name = dry === undefined ? undefined : nameOfNumber('move', dry)
  if (slot < 0 || name === undefined) return NO_MOVES
  const pp = setPp({ monId, move: slot }, { pp: 0, maxpp: maxPp(name, MOST_PP_UPS) })
  return { pp: [pp], copies: [] }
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

/** The most PP of a copied move. */
const COPIED_PP = 5

/** Every slot of a transformed Pokémon, which selected the moves `used` since. */
function copiedSlots(
  request: Protocol.MoveRequest,
  place: number,
  used: readonly number[],
): CopiedSlot[] {
  const shown = shownSlots(request, place)
  const struggles = isStruggle(request.active[place]?.moves ?? [])
  return (request.side.pokemon[place]?.moves ?? []).map((id, slot) => {
    const listed = shown.find((one) => one.slot === slot)
    if (listed !== undefined) return listed
    const move = numberOf(id)
    const most = Math.min(COPIED_PP, maxPp(nameOfNumber('move', move) ?? id, NO_PP_UPS))
    const uses = used.filter((one) => one === move).length
    return { slot, move, pp: struggles ? 0 : Math.max(0, most - uses), maxPp: most }
  })
}

/** Whether the party holds the request's move in this slot, with its most PP. */
const isOwn =
  ({ held }: Front) =>
  ({ slot, move, maxPp: most }: CopiedSlot): boolean =>
    held[slot]?.move === move && held[slot].maxPp === most

/** The slots that the page writes for `front`, which the request shows `count` moves of: those that
 * differ from the party's and those the party holds past them. With `all`, every shown slot, and
 * `moveWrites` empties the rest. */
function writtenSlots(
  shown: readonly CopiedSlot[],
  front: Front,
  { count, all }: { readonly count: number; readonly all: boolean },
): CopiedSlot[] {
  const own = isOwn(front)
  if (all) return shown.map((one) => (own(one) ? { ...one, own: true } : one))
  const past = front.held.flatMap((_, slot) => (slot < count ? [] : [emptied(slot)]))
  return [...shown.filter((one) => !own(one)), ...past]
}

/** What the menu needs of the Pokémon `front` at `place`. */
function movesAt(request: Protocol.MoveRequest, front: Front, place: number): MenuMoves {
  const member = request.side.pokemon[place]
  if (member === undefined || member.fainted) return NO_MOVES
  const { monId, species, copied } = front
  const count = member.moves.length
  if (copied !== undefined) {
    const slots = copiedSlots(request, place, copied)
    return { pp: [], copies: [{ monId, species, slots, count, all: true }] }
  }
  if (isStruggle(request.active[place]?.moves ?? [])) return drained(member.moves, front)
  const shown = shownSlots(request, place)
  if (shown.length === 0) return NO_MOVES
  const pp = shown
    .filter(isOwn(front))
    .map(({ slot, pp, maxPp: maxpp }) => setPp({ monId, move: slot }, { pp, maxpp }))
  const all = member.baseAbility === 'imposter'
  const slots = writtenSlots(shown, front, { count, all })
  const copy: CopiedMoves = { monId, species, slots, count, ...(all && { all }) }
  return { pp, copies: slots.length === 0 ? [] : [copy] }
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
  { slots, count, species, all }: CopiedMoves,
): MemoryWrite[] {
  const moves = fieldOf(mon, 'moves', 'BattleMon')
  if (count * moveWork.size > moves.size) {
    throw new Error(`Black 2 has no room for the moves your ${species} copied`)
  }
  const write = (layout: StructLayout, base: number, field: string, value: number): MemoryWrite => {
    const { offset, size } = fieldOf(layout, field, 'BattleMon')
    return { kind: 'bytes', field, address: base + offset, bytes: littleEndian(value, size, field) }
  }
  const room = Math.floor(moves.size / moveWork.size)
  const past = Array.from({ length: all ? room - count : 0 }, (_, i) => emptied(count + i))
  return [
    ...[...slots, ...past].flatMap(({ slot, move, pp, maxPp: most, own }) => {
      const at = address + moves.offset + slot * moveWork.size
      return [
        write(moveWork, at, 'surface.id', move),
        write(moveWork, at, 'surface.pp', pp),
        write(moveWork, at, 'surface.maxPP', most),
        write(moveWork, at, 'linked', own ? 1 : 0),
      ]
    }),
    write(mon, address, 'moveCount', count),
  ]
}
