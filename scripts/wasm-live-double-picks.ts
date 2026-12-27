// The near side's picks in the module's live double (scripts/wasm-live.ts, #251), one Pokémon
// after the other. The CHOOSE the game holds names the place, its list and whether B goes back.
// The picks are seeded random ones that the request and the pick before them allow, with four of
// the run's own: the right Pokémon takes the side's Tera, it goes back to the left one once, the
// Bag opens once at the second turn, and a move the Choice item locks is picked once. A run of the
// gimmicks (#252) says itself what each menu takes, and the run of the last places (#261) presses B
// once in the left list where that leaves the place empty.
import { Dex, type Move } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { POSITION } from '../src/gen3/stream/format.ts'
import { targetOf } from '../src/gen3/live-pick.ts'
import { type Gimmick, placeReason, type PlacePick } from '../src/live/answer.ts'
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
const SHOWN: ReadonlyMap<string, Shows> = new Map([
  ['normal', 'pick'],
  ['any', 'pick'],
  ['adjacentFoe', 'pick'],
  ['allAdjacentFoes', 'show'],
  ['allAdjacent', 'show'],
  ['all', 'show'],
  ['allyTeam', 'show'],
  ['foeSide', 'show'],
  ['self', 'none'],
  ['adjacentAlly', 'none'],
  ['randomNormal', 'none'],
  ['scripted', 'none'],
])

type Shows = 'pick' | 'show' | 'none'

/** The kinds that the pinned game parts in two, by the Dex's data: a move on the user's side that
 * raises or helps both its Pokémon shows them, and one that sets a condition or heals does not
 * (TARGET_USER_AND_ALLY against TARGET_USER in the expansion's moves_info.h). */
function sideShows({ target, boosts, sideCondition, flags }: Move): Shows | undefined {
  if (target === 'allies') return boosts ? 'show' : 'none'
  if (target !== 'allySide') return undefined
  return sideCondition === undefined && flags.distance === 1 ? 'show' : 'none'
}

export function gameShows(move: string, gimmick?: Gimmick): Shows {
  // The game asks for Struggle's target, which Showdown draws itself.
  const found = Dex.moves.get(move)
  const { id, target, category } = found
  // A damaging Z-Move and a Max Move aim at one Pokémon; a status Max Move is Max Guard.
  if (category !== 'Status' && (gimmick === 'zmove' || gimmick === 'max')) return 'pick'
  if (gimmick === 'max') return 'none'
  const shown = id === 'struggle' ? 'pick' : (sideShows(found) ?? SHOWN.get(target))
  if (shown === undefined) throw new Error(`what the game shows for ${move} is not known`)
  return shown
}

/** A move's place in the request, Showdown's target where it takes one, and the gimmick. */
interface MovePick {
  readonly slot: number
  readonly target?: number | undefined
  readonly gimmick?: Gimmick | undefined
}

/** A menu with the place it asks and the picks before it. */
export interface Place extends AskedMenu {
  readonly place: number
  readonly picks: readonly PlacePick[]
}

/** The position that the page reads as Showdown's target `wanted`. */
function positionOf(request: Protocol.MoveRequest, at: Place, move: MovePick, wanted: number) {
  const found = Object.values(POSITION).find((picked) => {
    const aimed = targetOf(request, at.place, move, picked)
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

/** The positions the target cursor can walk: under Dynamax it skips the ally. */
function walkable(at: Place, dynamax: boolean): ReadonlySet<number> {
  const standing = at.standing()
  if (!dynamax) return standing
  const ally = at.place === 0 ? POSITION.nearRight : POSITION.near
  return new Set([...standing].filter((position) => position !== ally))
}

/** Whether the pick makes a Max Move: it Dynamaxes, or the Pokémon is Dynamaxed. */
const isMax = (request: Protocol.MoveRequest, place: number, gimmick?: Gimmick): boolean => {
  const shown = request.active[place]
  return gimmick === 'max' || (shown?.maxMoves !== undefined && shown.canDynamax !== true)
}

/** What the keys do behind the move menu for `pick`; without a target of Showdown's, the cursor
 * stays where it starts. */
function aimOf(request: Protocol.MoveRequest, at: Place, pick: MovePick) {
  const max = isMax(request, at.place, pick.gimmick)
  const move = moveAt(request, at.place, pick.slot)
  const shows = gameShows(move, max ? 'max' : pick.gimmick)
  if (shows === 'none') return undefined
  if (shows === 'show') return { kind: 'show' } satisfies Aim
  const user = at.place === 0 ? POSITION.near : POSITION.nearRight
  const standing = walkable(at, max)
  const start = standing.has(POSITION.far) ? POSITION.far : POSITION.farRight
  const { target } = pick
  const to = target === undefined ? start : positionOf(request, at, pick, target)
  return { kind: 'pick', steps: leftPresses(user, standing, to), target: to } satisfies Aim
}

/** What a run wants of a menu; none for a pick by chance. */
interface DoubleWished {
  readonly pick: PlacePick
  /** The move place whose Z view the keys open and leave first. */
  readonly out?: number | undefined
}

export type DoubleWish = (at: Place) => DoubleWished | undefined

/** The right Pokémon takes the side's Tera as soon as its menu offers it. */
function withTera(at: Place, pick: PlacePick): PlacePick {
  if (at.place !== 1 || pick.kind !== 'move' || at.choose().gimmick !== 'tera') return pick
  return { ...pick, gimmick: 'terastallize' }
}

export class DoublePicker {
  private readonly random: () => number
  /** The left Pokémon's last pick, which the right one's has to fit. */
  private left: PlacePick = PASS
  private turns = 0
  private bag = false
  private back = false
  private lock = false
  private emptied: boolean

  private readonly wish: DoubleWish | undefined

  /** With `leaveLeft`, B once in a left list that the place can stay empty from (#261). */
  constructor(random: () => number, wish?: DoubleWish, leaveLeft = false) {
    this.random = random
    this.wish = wish
    this.emptied = !leaveLeft
  }

  /** The act for the menu that the game opened. */
  act(menu: AskedMenu): MenuAct {
    const choose = menu.choose()
    const place = choose.position === 'near' ? 0 : 1
    const picks = place === 0 ? [] : [choose.back ? this.left : PASS]
    const at = { ...menu, place, picks }
    return this.leftEmpty(at) ?? this.ownAct(at) ?? this.allowed(at)
  }

  /** B in the left list of a switch, whose right list then reads a pass before it. */
  private leftEmpty(at: Place): MenuAct | undefined {
    if (this.emptied || at.request.requestType !== 'switch' || at.place !== 0) return undefined
    if (!at.choose().back) return undefined
    this.emptied = true
    this.left = PASS
    return { kind: 'back', keys: backKeys() }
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
    return { kind: 'locked', keys: moveKeys(slot, undefined, aim) }
  }

  private draw<T>(list: readonly T[]): T {
    const drawn = list[Math.floor(this.random() * list.length)]
    if (drawn === undefined) throw new Error('nothing to pick from')
    return drawn
  }

  private allowed(at: Place): MenuAct {
    const wished = this.wish?.(at)
    const pick = wished?.pick ?? this.drawn(at)
    if (at.place === 0) this.left = pick
    return actOf(at, wished ? pick : withTera(at, pick), wished?.out)
  }

  /** A pick by chance among those the menu can make. */
  private drawn(at: Place): PlacePick {
    const open = openPicks(at)
    const moves = open.filter((pick) => pick.kind === 'move')
    const others = open.filter((pick) => pick.kind === 'switch')
    const wanted = others.length === 0 || (moves.length > 0 && this.random() < MOVE_SHARE)
    return this.draw(wanted ? moves : others)
  }
}

/** Whether the game's cursor can reach the pick's target: Showdown takes a fallen Pokémon's place
 * as well, which the game never offers. */
export function reachable(at: Place, pick: PlacePick): boolean {
  const { request } = at
  if (request.requestType !== 'move' || pick.kind !== 'move') return true
  if (pick.target === undefined) return true
  const aim = aimOf(request, at, { slot: pick.slot, gimmick: pick.gimmick })
  if (aim?.kind !== 'pick') return true
  const max = isMax(request, at.place, pick.gimmick)
  return walkable(at, max).has(positionOf(request, at, pick, pick.target))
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

/** The keys of the menu that make `pick`, START for its gimmick, after the Z view at `out` where
 * one is opened and left. */
export function actOf(at: Place, pick: PlacePick, out?: number): MenuAct {
  const { request } = at
  if (pick.kind === 'switch') return switchTo(at, pick.slot)
  if (pick.kind !== 'move' || request.requestType !== 'move') throw new Error('no pick')
  const aim = aimOf(request, at, pick)
  const keys = moveKeys(pick.slot, pick.gimmick, aim, out)
  return { kind: 'move', keys, ...(out === undefined ? {} : { out: true }) }
}
