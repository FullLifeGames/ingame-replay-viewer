// Synchronize's form in a battle log from Gen 5 on (#224), which both game backends read. The log
// names the ability on a line of its own, and the status that it gives back has no cause. Where the
// Pokémon that it answers has another status, Showdown writes a bare failure that names the holder
// of Synchronize, marks the line of the move that set it off `[still]` and drops that move's
// target, although the move had run by then.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from './events'
import type { PlacedRef, PokemonRef } from './types'

/** The ability whose status the log announces by an `-activate` line. */
export const SYNCHRONIZE = 'synchronize'

type EventOfKind<K extends ScriptEvent['kind']> = Extract<ScriptEvent, { readonly kind: K }>

/** Synchronize's activation, which names its holder. */
export type Activation = EventOfKind<'effectActivate'> & { readonly who: PlacedRef }

const sameRef = (a: PokemonRef, b: PokemonRef) => a.side === b.side && a.index === b.index

export const isActivation = (event: ScriptEvent | undefined): event is Activation =>
  event?.kind === 'effectActivate' &&
  event.who !== undefined &&
  event.effect.kind === 'ability' &&
  toID(event.effect.name) === SYNCHRONIZE

/** Whether `next` is the status that `activation` gives back: one with no cause, on another
 * Pokémon than the holder. */
export const isGivenBack = (
  activation: Activation,
  next: ScriptEvent | undefined,
): next is EventOfKind<'status'> =>
  next?.kind === 'status' && next.cause === undefined && !sameRef(next.who, activation.who)

/** Whether `next` is the bare failure of that status: it names the holder, no status and no
 * cause. */
export const isBareFailure = (activation: Activation, next: ScriptEvent | undefined): boolean =>
  next?.kind === 'fail' &&
  next.effect === undefined &&
  next.cause === undefined &&
  sameRef(next.who, activation.who)

/**
 * The Pokémon at which the game played `move`, a line marked `[still]` before a bare failure among
 * its `events`. That is Synchronize's holder, or, where the holder is the move's own user, whom a
 * contact ability woke, the first other Pokémon that the move damaged. Undefined for any other
 * move, and where the events name neither.
 */
export function stillMoveTarget(
  move: EventOfKind<'move'>,
  events: readonly ScriptEvent[],
): PlacedRef | undefined {
  const activation = events.find(
    (event, at): event is Activation => isActivation(event) && isBareFailure(event, events[at + 1]),
  )
  if (move.still === undefined || activation === undefined) return undefined
  if (!sameRef(activation.who, move.user)) return activation.who
  const hit = events.find(
    (event): event is EventOfKind<'damage'> =>
      event.kind === 'damage' && event.cause === undefined && !sameRef(event.who, move.user),
  )
  return hit?.who
}
