// The order in which the game tells a spread move (#160). The log names the Pokémon a spread move
// hits (`[spread]`) and writes a step of the move for all of them before the next step. The pinned
// expansion says first whom the move does not hit, eats the berries that weaken it and plays it
// (src/battle_move_resolution.c: `CancelerTargetFailure`, `CancelerAccuracyCheck`,
// `CancelerPreAnimActivations`, `CancelerMoveAnimation`). Then it tells each Pokémon hit to its end,
// its faint included, in the order of the battlers (`MoveEndNextTarget`), and the user's own lines
// after the last. The translation walks the events in that order. The engine tests of
// rom/gen3/test/replay_spread.c ("Replay: engine: …") pin it.
import { toID } from '@pkmn/dex'

import type { BattleScript, ScriptEvent } from '../../script/events'
import type { PlacedRef, PokemonRef } from '../../script/types'
import { POSITION } from '../stream/format'
import { namedPosition } from './active'
import { type EventOf, sameMon } from './context'
import { eventsOfMove } from './move-events'

/** A hit that a spread move made: on a Pokémon, or on its substitute. */
export type SpreadHit = (EventOf<'damage'> | EventOf<'effectEnd'> | EventOf<'effectActivate'>) & {
  readonly who: PlacedRef
}

/** The events of a spread move, as the game tells them. */
export interface SpreadOrder {
  /** What comes before the move's animation. */
  readonly before: readonly ScriptEvent[]
  /** The events of each Pokémon hit; none for a move that does no damage. */
  readonly targets: readonly (readonly ScriptEvent[])[]
  readonly after: readonly ScriptEvent[]
}

export type Spreads = ReadonlyMap<ScriptEvent, SpreadOrder>

const NO_HIT: ReadonlySet<ScriptEvent['kind']> = new Set(['miss', 'immune', 'block'])

/** Whether `event` is a move's hit; any damage with a cause is another thing's. */
export function isHit(event: ScriptEvent): event is SpreadHit {
  if (event.kind === 'damage') return event.cause === undefined && event.silent !== true
  if (event.kind === 'effectActivate') return event.damage === true && event.who !== undefined
  return (
    event.kind === 'effectEnd' && event.silent !== true && toID(event.effect.name) === 'substitute'
  )
}

const isRef = (value: unknown): value is PlacedRef =>
  typeof value === 'object' && value !== null && 'side' in value && 'index' in value

/** Whether a line of `event` names `who`, in whatever role. */
const names = (event: ScriptEvent, who: PokemonRef) =>
  Object.values(event).some((value) => isRef(value) && sameMon(value, who))

/** A spread move's events in the log's order, with what the rules below ask of them. */
interface Told {
  readonly user: PlacedRef
  readonly events: readonly ScriptEvent[]
  /** Those hit, in the order of the battlers; none for a move that does no damage. */
  readonly targets: readonly PlacedRef[]
  readonly firstHit: number
  readonly lastHit: number
  /** Where the lines after the targets' own start, such as the user's recoil. */
  readonly rest: number
}

const placeOf = (ref: PlacedRef) => POSITION[namedPosition(ref)]

/** Illusion can put one team member at both positions, so the position counts too. */
const isSame = (a: PlacedRef | undefined, b: PlacedRef) =>
  a !== undefined && sameMon(a, b) && placeOf(a) === placeOf(b)

const whoOf = (event: ScriptEvent) => ('who' in event ? event.who : undefined)

/**
 * The index of the target whose lines `event` belongs to: the Pokémon it is about, or the one
 * whose ability or item did it (Rough Skin); -1 for none.
 */
function ownerOf(event: ScriptEvent, targets: readonly PlacedRef[]): number {
  const own = targets.findIndex((target) => isSame(whoOf(event), target))
  if (own !== -1 || !('source' in event)) return own
  return targets.findIndex((target) => isSame(event.source, target))
}

/**
 * Where the lines after the targets' own start: at the first line of another Pokémon after the
 * last hit. An item that switches its holder out (Eject Button) belongs to the switch after it.
 */
function restOf(events: readonly ScriptEvent[], targets: readonly PlacedRef[], lastHit: number) {
  const rest = events.findIndex(
    (event, at) => at > lastHit && !NO_HIT.has(event.kind) && ownerOf(event, targets) === -1,
  )
  if (rest === -1) return events.length
  return events[rest]?.kind === 'switchIn' ? Math.max(rest - 1, lastHit + 1) : rest
}

function tell(user: PlacedRef, spread: readonly PlacedRef[], events: readonly ScriptEvent[]): Told {
  const firstHit = events.findIndex(isHit)
  const lastHit = events.findLastIndex(isHit)
  const targets = firstHit === -1 ? [] : spread.toSorted((a, b) => placeOf(a) - placeOf(b))
  return { user, events, targets, firstHit, lastHit, rest: restOf(events, targets, lastHit) }
}

/** Whether the event at `at` is the meal of a berry that weakens the hit: its line follows. */
function weakens(at: number, { events }: Told): boolean {
  const [meal, line] = events.slice(at, at + 2)
  return (
    meal?.kind === 'itemEnd' &&
    meal.eaten === true &&
    line?.kind === 'itemEnd' &&
    line.weakened === true &&
    sameMon(meal.who, line.who)
  )
}

/**
 * Whether the event at `at` is a target's faint, or an end that Showdown writes with it, that
 * comes after its own lines (#160, D8): no line between names the target.
 */
function faintsFirst(at: number, { events, rest }: Told): boolean {
  const faint = events.slice(0, at + 1).findLastIndex(({ kind }) => kind !== 'effectEnd')
  const event = events[faint]
  if (event?.kind !== 'faint' || !sameMon(whoOf(events[at] ?? event), event.who)) return false
  return !events.slice(rest, faint).some((between) => names(between, event.who))
}

/** Whether the event at `at` is of a Pokémon the move does not hit, or comes before its hits. */
function isBefore(event: ScriptEvent, at: number, { user, firstHit, lastHit }: Told): boolean {
  if (NO_HIT.has(event.kind) || at < firstHit) return true
  const who = whoOf(event)
  return at < lastHit && who !== undefined && !sameMon(who, user)
}

/** The target that tells the event at `at`, by its index, or the part before or after them. */
function partOf(event: ScriptEvent, at: number, told: Told): number | 'before' | 'after' {
  if (weakens(at, told)) return 'before'
  const owner = ownerOf(event, told.targets)
  if (owner === -1) return isBefore(event, at, told) ? 'before' : 'after'
  return at < told.rest || faintsFirst(at, told) ? owner : 'after'
}

function orderOf(told: Told): SpreadOrder {
  const parts = told.events.map((event, at) => ({ event, part: partOf(event, at, told) }))
  const eventsIn = (wanted: number | 'before' | 'after') =>
    parts.filter(({ part }) => part === wanted).map(({ event }) => event)
  return {
    before: eventsIn('before'),
    targets: told.targets.map((_, index) => eventsIn(index)),
    after: eventsIn('after'),
  }
}

/** `script` with the events of each spread move in the game's order, and those orders by move. */
export function orderSpreads(script: BattleScript): { script: BattleScript; spreads: Spreads } {
  const spreads = new Map<ScriptEvent, SpreadOrder>()
  const events = [...script.events]
  for (const [at, event] of script.events.entries()) {
    if (event.kind !== 'move' || event.spread === undefined) continue
    const told = eventsOfMove(script, event, at + 1)
    const order = orderOf(tell(event.user, event.spread, told))
    events.splice(at + 1, told.length, ...order.before, ...order.targets.flat(), ...order.after)
    spreads.set(event, order)
  }
  return { script: { ...script, events }, spreads }
}
