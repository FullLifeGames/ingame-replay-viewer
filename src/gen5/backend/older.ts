// The lines only an older generation logs (#139, lane plan D7), each named by a shape no Gen 5 log
// has. Two take Gen 5's shape before the writer plays them: a miss with no target, which Gen 1
// and Gen 2 log, gets the target of the move that opens its action; a status caused by the move
// that plays, which Gen 1 to 3 log, loses its cause when @pkmn's Gen 5 data gives that status to
// the move's target. Two list as a line Black 2 lacks: Gen 1's Reflect, Light Screen and Mist on
// one Pokémon, which Gen 5 holds as a side's condition, and the move that Gen 1's partial trapping
// stops. Rest gives no status in @pkmn's data, so its sleep keeps its cause and status.ts plays it.
import { PARTIAL_TRAP_SCENE, silentDetail } from '../../script/details.ts'
import type { ScriptEvent } from '../../script/events.ts'
import { sameRef } from './hits.ts'
import { gen5 } from './names.ts'
import type { EventOf } from './rules.ts'

/** The detail of a line only Gen 1 logs and Black 2 lacks: a Reflect, Light Screen or Mist that
 * guards one Pokémon. */
export function olderStartDetail(event: EventOf<'effectStart'>): string | undefined {
  const { name, kind } = event.effect
  const sided = (kind ?? 'move') === 'move' && gen5.moves.get(name)?.sideCondition !== undefined
  return sided ? silentDetail(`Gen 1's ${name} on one Pokémon`) : undefined
}

/** The detail of a move that Gen 1's partial trapping stops, the scene Emerald names alike. */
export const olderCantDetail = (event: EventOf<'cant'>): string | undefined =>
  event.reason.name === 'partiallytrapped' ? silentDetail(PARTIAL_TRAP_SCENE) : undefined

/** A miss with no target by `move`'s user, with `move`'s target. */
function missOf(event: EventOf<'miss'>, move: EventOf<'move'>): ScriptEvent {
  const { target } = move
  const reshapes = event.target === undefined && target !== undefined
  return reshapes && sameRef(move.user, event.user) ? { ...event, target } : event
}

/** A status that `move` gives its target, caused by `move`, with no cause. */
function statusOf(event: EventOf<'status'>, move: EventOf<'move'>): ScriptEvent {
  const { cause, ...uncaused } = event
  const ownStatus =
    cause?.kind === 'move' &&
    cause.name === move.move &&
    sameRef(event.who, move.target) &&
    gen5.moves.get(move.move)?.status === event.status
  return ownStatus ? uncaused : event
}

/** `event` in Gen 5's shape after `move`, the move that opens its action, or `event` itself. */
function reshaped(event: ScriptEvent, move: EventOf<'move'>): ScriptEvent {
  if (event.kind === 'miss') return missOf(event, move)
  return event.kind === 'status' ? statusOf(event, move) : event
}

/** `events` with each miss and status of an older generation's shape in Gen 5's, the move of a
 * turn holding until the next move or turn. */
export function inGen5Shape(events: readonly ScriptEvent[]): ScriptEvent[] {
  let move: EventOf<'move'> | undefined
  return events.map((event) => {
    if (event.kind === 'move') move = event
    if (event.kind === 'turn') move = undefined
    return move === undefined ? event : reshaped(event, move)
  })
}
