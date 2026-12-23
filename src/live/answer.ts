// What the player picked in the game's menus, as the answer Showdown expects to its request.

import type { Protocol } from '@pkmn/protocol'

import { asksRevival } from './revival.ts'

/** What the player picked: a move or a team member, by its place in the request, from 0. */
export interface PlayerPick {
  readonly kind: 'move' | 'switch' | 'lead'
  readonly slot: number
  /** A move pick that also terastallizes. */
  readonly tera?: boolean
}

/** What the player picked for one place of the side, the left one first. */
export type PlacePick =
  | (PlayerPick & {
      /** Where a move aims, as Showdown counts it: the foes 1 and 2 from its first place on, the
       * player's own places -1 and -2. */
      readonly target?: number
    })
  /** Nobody acts there: the Pokémon fainted, or the request asks the place for nobody. */
  | { readonly kind: 'pass' }

/** Why a pick has no answer. A word, since each game prints its own text. */
type Reason =
  /** A revival takes a fainted Pokémon alone. */
  | 'able'
  | 'absent'
  | 'active'
  | 'disabled'
  | 'double'
  | 'fainted'
  /** The request lists fewer moves than the Pokémon knows, as during Outrage. */
  | 'locked'
  /** The request asks for another kind of pick. */
  | 'other'
  /** The pick terastallizes and the request offers no Tera. */
  | 'tera'
  | 'trapped'
  /** The other player decides. */
  | 'wait'

/** Why one place's pick has no answer: `answerTo`'s reasons and three more. */
export type PlaceReason =
  | Exclude<Reason, 'double'>
  /** The place needs a pick and has none. */
  | 'none'
  /** The move needs another target, or takes none. */
  | 'target'
  /** The Pokémon already comes in at the other place. */
  | 'twice'

type RequestOf<T> = Extract<Protocol.Request, { requestType: T }>

function moveReason(
  { active, side }: RequestOf<'move'>,
  { slot, tera }: PlayerPick,
  place: number,
) {
  const shown = active[place]
  if (tera === true && shown?.canTerastallize === undefined) return 'tera'
  const move = shown?.moves[slot]
  if (move === undefined) {
    return side.pokemon[place]?.moves[slot] === undefined ? 'absent' : 'locked'
  }
  return 'disabled' in move && move.disabled ? 'disabled' : undefined
}

function switchReason(request: RequestOf<'move' | 'switch'>, slot: number, trapped = false) {
  const member = request.side.pokemon[slot]
  if (member === undefined) return 'absent'
  if (asksRevival(request)) return member.fainted ? undefined : 'able'
  if (member.active) return 'active'
  if (member.fainted) return 'fainted'
  return trapped ? 'trapped' : undefined
}

function turnReason(request: RequestOf<'move'>, pick: PlayerPick, place = 0) {
  const { kind, slot } = pick
  if (kind === 'move') return moveReason(request, pick, place)
  return kind === 'switch' ? switchReason(request, slot, request.active[place]?.trapped) : 'other'
}

const forcedReason = (request: RequestOf<'switch'>, { kind, slot }: PlayerPick) =>
  kind === 'switch' ? switchReason(request, slot) : 'other'

function leadReason({ side }: RequestOf<'team'>, { kind, slot }: PlayerPick) {
  if (kind !== 'lead') return 'other'
  return side.pokemon[slot] === undefined ? 'absent' : undefined
}

/** How many places of the side `request` asks about. */
export function placesOf(request: Protocol.Request): number {
  if (request.requestType === 'move') return request.active.length
  return request.requestType === 'switch' ? request.forceSwitch.length : 1
}

function reasonOf(request: Protocol.Request, pick: PlayerPick): Reason | undefined {
  if (placesOf(request) > 1) return 'double'
  switch (request.requestType) {
    case 'move':
      return turnReason(request, pick)
    case 'switch':
      return forcedReason(request, pick)
    case 'team':
      return leadReason(request, pick)
    case 'wait':
      return 'wait'
  }
}

const WORDS = { move: 'move', switch: 'switch', lead: 'team' }

/** A pick's words, without the request's ID. */
function wordsOf(pick: PlacePick): string {
  if (pick.kind === 'pass') return 'pass'
  const target = pick.target === undefined ? '' : ` ${String(pick.target)}`
  const tera = pick.tera === true ? ' terastallize' : ''
  return `${WORDS[pick.kind]} ${String(pick.slot + 1)}${target}${tera}`
}

/**
 * The answer with its request's ID (`move 2|7`), or why there is none. It names a move by its place:
 * `Protocol.parseRequest` writes Hidden Power's ID with the type, which Showdown does not take. The
 * request for Team Preview does not say whether the battle is a double, so a double's has an answer.
 */
export function answerTo(
  request: Protocol.Request,
  pick: PlayerPick,
): { choice: string } | { reason: Reason } {
  const reason = reasonOf(request, pick)
  if (reason !== undefined) return { reason }
  return { choice: `${wordsOf(pick)}|${String(request.rqid)}` }
}

/** The places the player may name for each target of Showdown's that a move asks about: the foes',
 * the ally's and the user's own. Every other target picks itself. */
const AIMS: ReadonlyMap<string | undefined, readonly ('foes' | 'ally' | 'self')[]> = new Map([
  ['normal', ['foes', 'ally']],
  ['any', ['foes', 'ally']],
  ['adjacentFoe', ['foes']],
  ['adjacentAlly', ['ally']],
  ['adjacentAllyOrSelf', ['ally', 'self']],
])

/** Where the player may aim a move whose target in the request is `kind`, from the side's `place`
 * in a battle with `places` a side, as Showdown counts; empty where it asks for no target: in a
 * single, for a spread move, and for a move the Pokémon is locked in. */
export function aimsOf(kind: string | undefined, place: number, places: number): number[] {
  if (places < 2) return []
  const own = -(place + 1)
  const all = Array.from({ length: places }, (_, at) => at + 1)
  const at = { foes: all, ally: all.map((n) => -n).filter((n) => n !== own), self: [own] }
  return (AIMS.get(kind) ?? []).flatMap((whose) => at[whose])
}

/** Where the player may aim the move in `slot` of the request's `place` (`aimsOf`). */
export function aimsAt({ active }: RequestOf<'move'>, place: number, slot: number): number[] {
  const move = active[place]?.moves[slot]
  const kind = move !== undefined && 'target' in move ? move.target : undefined
  return aimsOf(kind, place, active.length)
}

/** Whether the move in `slot` of the request's `place` aims at the ally alone: Helping Hand, the
 * moves that cannot take the user's own place. */
export function aimsAtAllyOnly(request: RequestOf<'move'>, place: number, slot: number): boolean {
  const aims = aimsAt(request, place, slot)
  return aims.length > 0 && aims.every((aim) => aim < 0 && aim !== -(place + 1))
}

/** `target` where the request takes no such one for the move that `pick` names. */
function aimReason(request: RequestOf<'move'>, pick: PlacePick, place: number) {
  if (pick.kind !== 'move') return undefined
  const aims = aimsAt(request, place, pick.slot)
  const fits = pick.target === undefined ? aims.length === 0 : aims.includes(pick.target)
  return fits ? undefined : 'target'
}

const PASS: PlacePick = { kind: 'pass' }

/** How many forced places stay empty, as the bench holds too few Pokémon for them. */
function spareOf({ forceSwitch, side }: RequestOf<'switch'>): number {
  const bench = side.pokemon.filter(({ active, fainted }) => !active && !fainted)
  return Math.max(0, forceSwitch.filter(Boolean).length - bench.length)
}

/** Why the side's `place` cannot act by its pick in a turn. */
function turnPlaceReason(request: RequestOf<'move'>, picks: readonly PlacePick[], place: number) {
  const pick = picks[place] ?? PASS
  const fainted = request.side.pokemon[place]?.fainted === true
  if (pick.kind === 'pass') return fainted ? undefined : 'none'
  if (fainted) return 'fainted'
  return turnReason(request, pick, place) ?? aimReason(request, pick, place)
}

/** Why nobody can come in at the side's `place` by its pick. */
function forcedPlaceReason(
  request: RequestOf<'switch'>,
  picks: readonly PlacePick[],
  place: number,
) {
  const pick = picks[place] ?? PASS
  const forced = request.forceSwitch[place] === true
  if (pick.kind !== 'pass') return forced ? forcedReason(request, pick) : 'other'
  const passes = request.forceSwitch
    .slice(0, place + 1)
    .filter((asked, at) => asked && (picks[at] ?? PASS).kind === 'pass')
  return forced && passes.length > spareOf(request) ? 'none' : undefined
}

/** Whether the pick for `place` sends in a Pokémon that an earlier place's pick sends in. */
function isTwice(picks: readonly PlacePick[], place: number): boolean {
  const pick = picks[place]
  if (pick?.kind !== 'switch') return false
  return picks.slice(0, place).some((other) => other.kind === 'switch' && other.slot === pick.slot)
}

/** Why the pick for `place` has no answer, beside the picks for the places before it. */
function placeReason(
  request: Protocol.Request,
  picks: readonly PlacePick[],
  place: number,
): PlaceReason | undefined {
  if (request.requestType === 'wait') return 'wait'
  if (place >= placesOf(request)) return 'other'
  if (request.requestType === 'move') return turnPlaceReason(request, picks, place)
  if (request.requestType === 'switch') return forcedPlaceReason(request, picks, place)
  const pick = picks[place] ?? PASS
  return pick.kind === 'pass' ? 'none' : leadReason(request, pick)
}

/**
 * The answer for the whole side, from a pick for each place (`move 1 2, switch 4|7`), or the first
 * place whose pick has none and why. Showdown takes a target for a move that asks for one and no
 * target for another. A single's answer reads as `answerTo` writes it.
 */
export function answerAll(
  request: Protocol.Request,
  picks: readonly PlacePick[],
): { choice: string } | { reason: PlaceReason; place: number } {
  const count = Math.max(placesOf(request), picks.length)
  const all = Array.from({ length: count }, (_, place) => picks[place] ?? PASS)
  const reasons = all.map(
    (_, place) =>
      placeReason(request, picks, place) ?? (isTwice(picks, place) ? 'twice' : undefined),
  )
  const place = reasons.findIndex((reason) => reason !== undefined)
  const reason = reasons[place]
  if (reason !== undefined) return { reason, place }
  return { choice: `${all.map(wordsOf).join(', ')}|${String(request.rqid)}` }
}
