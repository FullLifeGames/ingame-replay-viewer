// The near side's picks in the module's live double (scripts/wasm-live.ts, #251), one Pokémon
// after the other. The CHOOSE the game holds names the place, its list and whether B goes back.
// The picks are seeded random ones that the request and the pick before them allow, with four of
// the run's own: the right Pokémon takes the side's Tera, it goes back to the left one once, the
// Bag opens once at the second turn, and a move the Choice item locks is picked once.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { NO_TYPE } from '../src/gen3/stream/choose.ts'
import { POSITION } from '../src/gen3/stream/format.ts'
import { targetOf } from '../src/gen3/live-pick.ts'
import { placeReason, type PlacePick } from '../src/live/answer.ts'
import { placePicks } from '../src/live/draw.ts'
import { asksRevival } from '../src/live/revival.ts'
import type { AskedMenu, MenuAct } from './wasm-live-battle.ts'
import {
  type Aim,
  backKeys,
  bagKeys,
  leftPresses,
  moveKeys,
  reviveKeys,
  switchKeys,
} from './wasm-run-choose-keys.ts'

/** The turn whose left menu opens the Bag first. */
const BAG_AT = 2
/** The turn from which the right menu goes back. */
const BACK_AT = 3
/** How often a place picks a move where it could switch as well. */
const MOVE_SHARE = 0.75

const PASS: PlacePick = { kind: 'pass' }

/** What the game shows behind its move menu in a double, by the kind of target the move has in the
 * Dex: its target pick, or the Pokémon it hits. */
const SHOWN: ReadonlyMap<string, 'pick' | 'show' | 'none'> = new Map([
  ['normal', 'pick'],
  ['any', 'pick'],
  ['adjacentFoe', 'pick'],
  ['allAdjacentFoes', 'show'],
  ['allAdjacent', 'show'],
  ['all', 'show'],
  ['foeSide', 'show'],
  ['self', 'none'],
  ['adjacentAlly', 'none'],
])

export function gameShows(move: string): 'pick' | 'show' | 'none' {
  // The game asks for Struggle's target, which Showdown draws itself.
  const { id, target } = Dex.moves.get(move)
  const shown = id === 'struggle' ? 'pick' : SHOWN.get(target)
  if (shown === undefined) throw new Error(`what the game shows for ${move} is not known`)
  return shown
}

/** A move's place in the request and Showdown's target, where it takes one. */
interface MovePick {
  readonly slot: number
  readonly target?: number | undefined
}

/** A menu with the place it asks and the picks before it. */
export interface Place extends AskedMenu {
  readonly place: number
  readonly picks: readonly PlacePick[]
}

/** The position that the page reads as Showdown's target `wanted`. */
function positionOf(request: Protocol.MoveRequest, at: Place, slot: number, wanted: number) {
  const found = Object.values(POSITION).find((picked) => {
    const aimed = targetOf(request, at.place, slot, picked)
    return 'target' in aimed && aimed.target === wanted
  })
  if (found === undefined) throw new Error(`no position stands for target ${String(wanted)}`)
  return found
}

/** The move the game reads at the pick's place in the list; a recharge stands for the Pokémon's
 * first move, as CHOOSE holds it. */
function moveAt(request: Protocol.MoveRequest, place: number, slot: number): string {
  const id = request.active[place]?.moves[slot]?.id
  const own = request.side.pokemon[place]?.moves[0]
  return (id === 'recharge' ? own : id) ?? ''
}

/** What the keys do behind the move menu for `pick`; without a target of Showdown's, the cursor
 * stays where it starts. */
function aimOf(request: Protocol.MoveRequest, at: Place, { slot, target }: MovePick) {
  const shows = gameShows(moveAt(request, at.place, slot))
  if (shows === 'none') return undefined
  if (shows === 'show') return { kind: 'show' } satisfies Aim
  const user = at.place === 0 ? POSITION.near : POSITION.nearRight
  const standing = at.standing()
  const start = standing.has(POSITION.far) ? POSITION.far : POSITION.farRight
  const to = target === undefined ? start : positionOf(request, at, slot, target)
  return { kind: 'pick', steps: leftPresses(user, standing, to), target: to } satisfies Aim
}

export class DoublePicker {
  private readonly random: () => number
  /** The left Pokémon's last pick, which the right one's has to fit. */
  private left: PlacePick = PASS
  private turns = 0
  private bag = false
  private back = false
  private lock = false

  constructor(random: () => number) {
    this.random = random
  }

  /** The act for the menu that the game opened. */
  act(menu: AskedMenu): MenuAct {
    const choose = menu.choose()
    const place = choose.position === 'near' ? 0 : 1
    const picks = place === 0 ? [] : [choose.back ? this.left : PASS]
    const at = { ...menu, place, picks }
    return this.ownAct(at) ?? this.allowed(at)
  }

  /** The acts that have no answer for Showdown, each once. */
  private ownAct(at: Place): MenuAct | undefined {
    const { request, place } = at
    if (request.requestType !== 'move') return undefined
    if (place === 0) this.turns += 1
    if (place === 0 && !this.bag && this.turns >= BAG_AT) {
      this.bag = true
      return { kind: 'bag', keys: bagKeys() }
    }
    if (place === 1 && !this.back && at.choose().back && this.turns >= BACK_AT) {
      this.back = true
      return { kind: 'back', keys: backKeys() }
    }
    return this.locked(at, request)
  }

  private locked(at: Place, request: Protocol.MoveRequest): MenuAct | undefined {
    const moves = request.active[at.place]?.moves ?? []
    const slot = moves.findIndex((move) => 'disabled' in move && move.disabled)
    if (this.lock || slot < 0) return undefined
    this.lock = true
    const aim = aimOf(request, at, { slot })
    return { kind: 'locked', keys: moveKeys(slot, false, aim) }
  }

  private draw<T>(list: readonly T[]): T {
    const drawn = list[Math.floor(this.random() * list.length)]
    if (drawn === undefined) throw new Error('nothing to pick from')
    return drawn
  }

  private allowed(at: Place): MenuAct {
    const open = openPicks(at)
    const moves = open.filter((pick) => pick.kind === 'move')
    const others = open.filter((pick) => pick.kind === 'switch')
    const wanted = others.length === 0 || (moves.length > 0 && this.random() < MOVE_SHARE)
    const pick = this.draw(wanted ? moves : others)
    if (at.place === 0) this.left = pick
    const tera = at.place === 1 && pick.kind === 'move' && at.choose().teraType !== NO_TYPE
    return actOf(at, pick, tera)
  }
}

/** Whether the game's cursor can reach the pick's target: Showdown takes a fallen Pokémon's place
 * as well, which the game never offers. */
function reachable(at: Place, pick: PlacePick): boolean {
  const { request } = at
  if (request.requestType !== 'move' || pick.kind !== 'move') return true
  if (pick.target === undefined) return true
  const aim = aimOf(request, at, { slot: pick.slot })
  if (aim?.kind !== 'pick') return true
  return at.standing().has(positionOf(request, at, pick.slot, pick.target))
}

/** The picks the menu can make: the ones Showdown takes beside those before them and the game's
 * cursors can reach. */
export function openPicks(at: Place): PlacePick[] {
  const { request, place, picks } = at
  return placePicks(request, place).filter(
    (pick) =>
      pick.kind !== 'pass' &&
      placeReason(request, [...picks, pick], place) === undefined &&
      reachable(at, pick),
  )
}

/** The list's `row` is the request's, and CHOOSE names the party slot at each row. */
function switchTo(at: Place, row: number): MenuAct {
  const { request } = at
  const slot = at.choose().order[row]
  if (slot === undefined) throw new Error(`the list has no row ${String(row)}`)
  if (asksRevival(request)) return { kind: 'revive', keys: reviveKeys({ row, slot }) }
  const fromTurn = request.requestType === 'move'
  return { kind: fromTurn ? 'switch' : 'forced', keys: switchKeys({ row, slot, fromTurn }) }
}

/** The keys of the menu that make `pick`, one of `openPicks`, with Tera where `tera` says so. */
export function actOf(at: Place, pick: PlacePick, tera: boolean): MenuAct {
  const { request } = at
  if (pick.kind === 'switch') return switchTo(at, pick.slot)
  if (pick.kind !== 'move' || request.requestType !== 'move') throw new Error('no pick')
  const aim = aimOf(request, at, { slot: pick.slot, target: pick.target })
  return { kind: 'move', keys: moveKeys(pick.slot, tera, aim) }
}
