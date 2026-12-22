// One round of live play in Black 2 (#177): when the battle is ready, which of the player's menus a
// request opens, what the player's picks in that menu answer, and the PP of the Pokémon in place
// before a turn's menu. A double's menu asks for both of them (#199). The game's party order is the
// request's (D10): both swap the incoming Pokémon to the place it fills, so the page follows each
// send-in of the player's side from the start's order and checks the pick's slot against the
// request by base species. Pure: no Node, no DOM.
import type { Protocol } from '@pkmn/protocol'

import { aimsAt, answerAll, type PlacePick, type PlaceReason } from '../live/answer.ts'
import type { LiveBattle } from '../live/battle.ts'
import { followOrder } from '../live/party.ts'
import type { BattleScript } from '../script/events.ts'
import { placeOf } from '../script/places.ts'
import type { PlacedRef } from '../script/types.ts'
import { LiveStopError } from './backend/live-refusal.ts'
import { type LiveStart, partiesAt } from './backend/live-replay.ts'
import { baseSpecie, gen5, gen5Move, nameOfNumber } from './backend/names.ts'
import { isSeal } from './backend/seals.ts'
import { stands } from './backend/used-moves.ts'
import type { BattleSetup } from './bw2-numbers.ts'
import { askedTarget } from './live-targets.ts'
import { type Menu, type MenuPick, setPp } from './menu.ts'
import type { ServerCommand } from './server-cmd.ts'

/** The move that the game picks by itself where its menu bars every move. */
const STRUGGLE = gen5Move('Struggle')

/** The player's side in the game: its party in the game's order by base species (`nearParty`), and
 * the battle's setup, which names the positions a move aims at. */
export interface NearSide {
  readonly held: readonly string[]
  readonly setup: BattleSetup
  /** The places where the game may bar the move its Pokémon is locked into (`lockBars`). */
  readonly lockBars: readonly number[]
}

/** Whether the page can fix the battle's start: the log reached turn 1, the player is known and
 * the open request asks for a move. */
export function liveReady({ log, player, request }: LiveBattle): boolean {
  return player !== undefined && request?.requestType === 'move' && log.includes('|turn|1\n')
}

/** The places of the player's side that `request` asks to fill, counted from 0 on the left. */
export const forcedPlaces = (request: Protocol.Request): number[] =>
  request.requestType === 'switch'
    ? request.forceSwitch.flatMap((forced, place) => (forced ? [place] : []))
    : []

/** The menu a request opens: a turn's menu for a move, the party list after a faint when a Pokémon
 * in one of the places to fill fainted, else the party list in the middle of a turn; none while the
 * player waits. */
export function menuOf(request: Protocol.Request): Menu | undefined {
  if (request.requestType === 'move') return 'turn'
  if (request.requestType !== 'switch') return undefined
  const fainted = forcedPlaces(request).some((place) => request.side.pokemon[place]?.fainted)
  return fainted ? 'fainted' : 'midTurn'
}

/** The player's party in the game's order now: each member's base species and the slot it held
 * at the start, after every send-in of the player's side in `script`, the true log's
 * (../live/true-log.ts), and its places whose locked move the game may bar. */
export function nearParty(
  script: BattleScript,
  start: Pick<LiveStart, 'parties' | 'members'>,
): { species: string[]; slots: number[]; lockBars: number[] } {
  const first = partiesAt(script, start).order.near
  const order = followOrder(first, script.events, 'near')
  const species = order.map((index) => baseSpecie(script.teams.near[index]?.species ?? '').name)
  const slots = order.map((index) => first.indexOf(index))
  return { species, slots, lockBars: lockBars(script, order) }
}

/** Whether another Pokémon came in at the place where `who` stood by the event at `at`; after an
 * Ally Switch the place does not tell. */
function hasLeft(events: BattleScript['events'], at: number, who: PlacedRef): boolean {
  const later = events.slice(at + 1).filter((one) => 'who' in one && one.who.side === who.side)
  if (later.some(({ kind }) => kind === 'swap')) return false
  return later.some((one) => one.kind === 'switchIn' && placeOf(one.who) === placeOf(who))
}

/** The player's places whose Pokémon Black 2's menu may keep from the one move it is locked into:
 * Torment or Disable stands on it, or a foe's Imprison does (#226). The game asks a locked Pokémon
 * for no move, so its bars hold there too, and Showdown takes that move alone. */
function lockBars({ events }: Pick<BattleScript, 'events'>, order: readonly number[]): number[] {
  const now = { events, at: events.length }
  const sealed = events.some(
    (event, at) => isSeal(event) && event.who.side === 'far' && !hasLeft(events, at, event.who),
  )
  return [0, 1].filter((place) => {
    const index = order[place]
    if (index === undefined) return false
    const who = { side: 'near', index } as const
    return sealed || stands('torment', now, who) || stands('disable', now, who)
  })
}

/** A move's number in Gen 5 from a request's ID: Showdown adds the type to Hidden Power's ID and
 * the power to Return's, Frustration's and the active list's Hidden Power. */
export const moveNum = (id: string): number | undefined =>
  (gen5.moves.get(id) ?? gen5.moves.get(id.replace(/\d+$/, '')))?.num

/** Whether `request` lists one move alone at the player's `place` that the Pokémon there does not
 * know: "recharge" after Hyper Beam and its like, Struggle, or a move another one called. Black 2's
 * menu cannot show it, so any move picked there stands for it (#199). */
export function foreignMove(request: Protocol.MoveRequest, place: number): boolean {
  const shown = request.active[place]?.moves ?? []
  const known = (request.side.pokemon[place]?.moves ?? []).map(moveNum)
  return shown.length === 1 && !known.includes(moveNum(shown[0]?.id ?? ''))
}

/** A place's pick as `answerAll` takes it, or why the game's action has none there. */
type Mapped = PlacePick | { reason: PlaceReason }

/** Whether Showdown hides that a foe's Imprison bars moves at `place`. */
const isHinted = (request: Protocol.MoveRequest, place: number): boolean =>
  request.active[place]?.maybeDisabled === true

/** Showdown's answer to a Struggle that the game picked by itself while `shown` still lists moves:
 * Showdown hides which of them a foe's Imprison bars (`maybeDisabled`), and turns any of them into
 * Struggle where all are barred (#226). A double's move takes the first place it may aim at. */
function hiddenStruggle(
  request: Protocol.MoveRequest,
  place: number,
  move: number,
): PlacePick | undefined {
  const shown = request.active[place]
  if (move !== STRUGGLE || !isHinted(request, place)) return undefined
  const slot = (shown?.moves ?? []).findIndex((move) => !('disabled' in move && move.disabled))
  if (slot === -1) return undefined
  const [target] = aimsAt(request, place, slot)
  return { kind: 'move', slot, ...(target === undefined ? {} : { target }) }
}

/** Whether Showdown takes one move alone at `place`, by a lock that it does not hide, and `move` is
 * another one. */
function isLockedOut(request: Protocol.MoveRequest, place: number, move: number): boolean {
  const [only, another] = request.active[place]?.moves ?? []
  return another === undefined && !isHinted(request, place) && moveNum(only?.id ?? '') !== move
}

/** Showdown's answer to a `move` that the game picked at `place` though Showdown does not list it:
 * the one move it takes there, where that is a foreign one, or where the Pokémon is locked into it
 * and the game picks Struggle by itself or may bar it (`lockBars`). */
function unaskedPick(
  request: Protocol.MoveRequest,
  move: number,
  place: number,
  bars: readonly number[],
): PlacePick | undefined {
  const mayBar = move === STRUGGLE || bars.includes(place)
  if (foreignMove(request, place) || (mayBar && isLockedOut(request, place, move))) {
    return { kind: 'move', slot: 0 }
  }
  return hiddenStruggle(request, place, move)
}

/** The place in the request's list of the move that the game's player picked at `place`. */
function movePick(
  request: Protocol.MoveRequest,
  pick: MenuPick & { kind: 'move' },
  place: number,
  { setup, lockBars }: NearSide,
): Mapped {
  const unasked = unaskedPick(request, pick.move, place, lockBars)
  if (unasked !== undefined) return unasked
  const shown = request.active[place]?.moves ?? []
  const slot = shown.findIndex(({ id }) => moveNum(id) === pick.move)
  if (slot !== -1) {
    const target = askedTarget(setup, aimsAt(request, place, slot), pick.target)
    return { kind: 'move', slot, ...(target === undefined ? {} : { target }) }
  }
  const known = request.side.pokemon[place]?.moves ?? []
  if (known.some((id) => moveNum(id) === pick.move)) return { reason: 'locked' }
  const name = nameOfNumber('move', pick.move) ?? 'a move'
  const stop = { kind: 'move', move: name } as const
  throw new LiveStopError(`the game picked ${name}, which Showdown's front does not know`, stop)
}

function switchPick(request: Protocol.Request, slot: number, held: readonly string[]): Mapped {
  const member = request.side?.pokemon[slot]
  const holds = held[slot]
  if (member !== undefined && holds !== undefined) {
    const asked = baseSpecie(member.speciesForme).name
    if (asked !== holds) {
      const stop = { kind: 'slot', slot: slot + 1, game: holds, showdown: asked } as const
      const at = String(slot + 1)
      throw new LiveStopError(`the game holds ${holds} at slot ${at}, Showdown ${asked}`, stop)
    }
  }
  return { kind: 'switch', slot }
}

/** The game's action for each of the player's places: a turn's actions come in the places' order,
 * and a party list's name the place they fill. */
function byPlace(request: Protocol.Request, picks: readonly MenuPick[]): readonly MenuPick[] {
  if (request.requestType !== 'switch') return picks
  return request.forceSwitch.map(
    (_, place) =>
      picks.find((pick) => pick.kind === 'switch' && pick.place === place) ?? { kind: 'none' },
  )
}

/** The pick for `place` as Showdown counts it; a fainted Pokémon passes in a turn, whatever the
 * game says. Throws by name on a move the Pokémon there does not know and on a slot whose Pokémon
 * differs from the request's. */
function mapped(request: Protocol.Request, pick: MenuPick, place: number, near: NearSide): Mapped {
  const turn = request.requestType === 'move' ? request : undefined
  if (pick.kind === 'none' || turn?.side.pokemon[place]?.fainted) return { kind: 'pass' }
  if (pick.kind === 'switch') return switchPick(request, pick.slot, near.held)
  if (pick.kind === 'other' || turn === undefined) return { reason: 'other' }
  return movePick(turn, pick, place, near)
}

/** The answer Showdown takes for the player's `picks` in the game's menu, one for each Pokémon it
 * asked, or the first place whose pick has none and why. Throws by name as `mapped` does. */
export function liveAnswer(
  request: Protocol.Request,
  picks: readonly MenuPick[],
  near: NearSide,
): { choice: string } | { reason: PlaceReason; place: number } {
  if (request.requestType === 'wait') return { reason: 'wait', place: 0 }
  const all: PlacePick[] = []
  for (const [place, pick] of byPlace(request, picks).entries()) {
    const asked = mapped(request, pick, place, near)
    if ('reason' in asked) return { reason: asked.reason, place }
    all.push(asked)
  }
  return answerAll(request, all)
}

/** The PP of the Pokémon `monId` at the player's `place`. */
function ppAt(request: Protocol.MoveRequest, monId: number, place: number): ServerCommand[][] {
  const member = request.side.pokemon[place]
  if (member === undefined || member.fainted) return []
  const known = member.moves.map(moveNum)
  return (request.active[place]?.moves ?? []).flatMap((shown) => {
    if (!('maxpp' in shown)) return []
    const move = known.indexOf(moveNum(shown.id))
    return move === -1 ? [] : [setPp({ monId, move }, shown)]
  })
}

/** The commands that set the PP of the player's Pokémon in place to the request's, a list per move,
 * each move by its place in the Pokémon's own list, which the game holds in the same order.
 * `monIds` names the Pokémon from the left. A move with no PP in the list, as a locked one, keeps
 * what it holds, and so does a fainted Pokémon. */
export function ppCommands(request: Protocol.Request, monIds: readonly number[]) {
  if (request.requestType !== 'move') return []
  return monIds.flatMap((monId, place) => ppAt(request, monId, place))
}
