// The places of a side as a request of Showdown's asks them: which ones need a pick, where a move
// may aim, and why one place's pick has no answer beside the picks before it (#199, #251).
import type { Protocol } from '@pkmn/protocol'

import type { PlacePick, PlaceReason, PlayerPick } from './answer.ts'
import { asksRevival } from './revival.ts'

/** The request of one kind. */
export type RequestOf<T> = Extract<Protocol.Request, { requestType: T }>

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

/** Why a turn's pick for `place` has no answer, the pick's target aside. */
export function turnReason(request: RequestOf<'move'>, pick: PlayerPick, place = 0) {
  const { kind, slot } = pick
  if (kind === 'move') return moveReason(request, pick, place)
  return kind === 'switch' ? switchReason(request, slot, request.active[place]?.trapped) : 'other'
}

/** Why a forced switch's pick has no answer. */
export const forcedReason = (request: RequestOf<'switch'>, { kind, slot }: PlayerPick) =>
  kind === 'switch' ? switchReason(request, slot) : 'other'

/** Why a pick at Team Preview has no answer. */
export function leadReason({ side }: RequestOf<'team'>, { kind, slot }: PlayerPick) {
  if (kind !== 'lead') return 'other'
  return side.pokemon[slot] === undefined ? 'absent' : undefined
}

/** How many places of the side `request` asks about. */
export function placesOf(request: Protocol.Request): number {
  if (request.requestType === 'move') return request.active.length
  return request.requestType === 'switch' ? request.forceSwitch.length : 1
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

/** `target` where the request takes no such one for the move that `pick` names. */
function aimReason(request: RequestOf<'move'>, pick: PlacePick, place: number) {
  if (pick.kind !== 'move') return undefined
  const aims = aimsAt(request, place, pick.slot)
  const fits = pick.target === undefined ? aims.length === 0 : aims.includes(pick.target)
  return fits ? undefined : 'target'
}

const PASS: PlacePick = { kind: 'pass' }

/** How many Pokémon of the side can come in. */
const benchOf = ({ side }: RequestOf<'switch'>): number =>
  side.pokemon.filter(({ active, fainted }) => !active && !fainted).length

/** How many forced places stay empty, as the bench holds too few Pokémon for them. */
const spareOf = (request: RequestOf<'switch'>): number =>
  Math.max(0, request.forceSwitch.filter(Boolean).length - benchOf(request))

/** Whether nobody can act at the side's `place` in a turn: its Pokémon fainted (the request may
 * have `null` for its moves then) or commands from inside Dondozo. */
function isIdle({ side }: RequestOf<'move'>, place: number): boolean {
  const member = side.pokemon[place]
  return member?.fainted === true || member?.commanding === true
}

/** Whether a forced switch asks for a pick at `place`: it revives, or it is forced and the places
 * before it leave a Pokémon to send in. */
function isSentTo(request: RequestOf<'switch'>, place: number): boolean {
  const revives = (at: number) => request.side.pokemon[at]?.reviving === true
  if (request.forceSwitch[place] !== true) return false
  if (revives(place)) return true
  const before = request.forceSwitch.slice(0, place).filter((forced, at) => forced && !revives(at))
  return before.length < benchOf(request)
}

/**
 * Whether the player picks for the side's `place`. Where this says no, the place gets no menu and
 * the answer passes there: nobody can act (`isIdle`), no switch is forced, the last Pokémon goes to
 * a place before it, or the other player decides.
 */
export function asksPlace(request: Protocol.Request, place: number): boolean {
  if (request.requestType === 'move') return place < placesOf(request) && !isIdle(request, place)
  if (request.requestType === 'switch') return isSentTo(request, place)
  return request.requestType === 'team' && place === 0
}

/** Why the side's `place` cannot act by its pick in a turn. */
function turnPlaceReason(request: RequestOf<'move'>, picks: readonly PlacePick[], place: number) {
  const pick = picks[place] ?? PASS
  const idle = isIdle(request, place)
  if (pick.kind === 'pass') return idle ? undefined : 'none'
  if (request.side.pokemon[place]?.fainted === true) return 'fainted'
  if (idle) return 'other'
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

/** Whether a pick before `place` terastallizes, which a side does once a battle. */
export const teraTaken = (picks: readonly PlacePick[], place: number): boolean =>
  picks.slice(0, place).some((pick) => pick.kind === 'move' && pick.tera === true)

/** What the pick for `place` asks for that an earlier place's pick took: the Pokémon it sends in,
 * or the side's one Terastallization. */
function takenReason(picks: readonly PlacePick[], place: number) {
  const pick = picks[place]
  if (pick?.kind === 'move')
    return pick.tera === true && teraTaken(picks, place) ? 'tera' : undefined
  if (pick?.kind !== 'switch') return undefined
  const twice = picks
    .slice(0, place)
    .some((other) => other.kind === 'switch' && other.slot === pick.slot)
  return twice ? 'twice' : undefined
}

/** Why the pick for `place` has no answer by what the request says of the place. */
function ownReason(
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
 * Why the pick for `place` (none counts as a pass) has no answer beside the picks for the places
 * before it, or undefined where it has one. It reads nothing of the places after it, so a game asks
 * it after each place's menu.
 */
export const placeReason = (
  request: Protocol.Request,
  picks: readonly PlacePick[],
  place: number,
): PlaceReason | undefined => ownReason(request, picks, place) ?? takenReason(picks, place)
