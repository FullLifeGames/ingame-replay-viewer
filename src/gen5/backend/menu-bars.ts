// What Black 2's client bars a move of the player's by, the Choice lock aside (#272): the question
// behind the words on a barred move and the PP under Struggle. Showdown's request disables a move
// without saying why, and a list of Struggle alone names no move at all. The bars are the ones that
// IsUnselectableMove and CheckImprison (pokebw2's src/battle/btl_client.c and btl_field.c) read,
// taken from the log as the page's blocks set them in the client: Taunt, Torment, Disable, Heal
// Block, Encore, Gravity and a foe's Imprison. A seal of a foe's Imprison holds the moves the log
// has shown (shown-moves.ts), so one it never showed is no bar in the client either. It also says
// which moves the Pokémon used while its item worked, which alone can lock it. Pure: the moves come
// from the libraries.
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import { effectId, gen5, gen5Move, nameOfNumber } from './names.ts'
import type { EventOf } from './rules.ts'
import { isSeal } from './seals.ts'
import { knownMoves } from './shown-moves.ts'
import { barsMove, isOf, selectedSince, stands, stayOf } from './used-moves.ts'

/** Whether the effect of the move `id` stands on the field after `events`. */
function fieldStands(events: readonly ScriptEvent[], id: string): boolean {
  const last = events.findLast(
    (one): one is EventOf<'fieldStart'> =>
      (one.kind === 'fieldStart' || one.kind === 'fieldEnd') &&
      effectId('move', one.condition.name) === id,
  )
  return last?.kind === 'fieldStart'
}

/** Whether `who`'s item does nothing as the event at `at` comes: under Magic Room or Embargo. */
export const itemRests = (
  at: { readonly events: readonly ScriptEvent[]; readonly at: number },
  who: PokemonRef,
): boolean => fieldStands(at.events.slice(0, at.at), 'magicroom') || stands('embargo', at, who)

/** Whether `event` changed the item that a Pokémon of `names` holds. Frisk only shows it. */
const isItemChange = (names: readonly PokemonRef[], event: ScriptEvent): boolean =>
  (event.kind === 'item' || event.kind === 'itemEnd') &&
  effectId('ability', event.cause?.name) !== 'frisk' &&
  isOf({ names }, event.who)

/** The moves that `who` selected since it came in while its item worked and since the item last
 * came to it: the ones that can have locked it. */
export function workedMoves(events: readonly ScriptEvent[], who: PokemonRef): EventOf<'move'>[] {
  const stay = stayOf(events, events.length, who)
  const came = stay.events.findLast((one) => isItemChange(stay.names, one))
  const from = came === undefined ? -1 : events.indexOf(came)
  return selectedSince({ events, at: events.length }, who).filter((move) => {
    const at = events.indexOf(move)
    return at > from && !itemRests({ events, at }, who)
  })
}

/** The foes in place that started Imprison, by position, and the ones that transformed. */
interface Sealing {
  readonly places: Map<string, PokemonRef>
  readonly copies: Set<number>
}

/** Ends the seals of the foe `index`, which left the field or turned into another Pokémon. */
function endSeals({ places }: Sealing, index: number): void {
  for (const [place, one] of places) if (one.index === index) places.delete(place)
}

/** Follows one event of a foe: a seal starts, and it ends as its user leaves or transforms. */
function followSeal(sealing: Sealing, event: ScriptEvent): void {
  if (!('who' in event) || event.who.side !== 'far') return
  const { kind, who } = event
  const { places, copies } = sealing
  const place = who.position ?? ''
  if (isSeal(event) && !copies.has(who.index)) places.set(place, who)
  if (kind === 'switchIn') {
    copies.delete(who.index)
    places.delete(place)
  }
  if (kind === 'transform') copies.add(who.index)
  if (kind === 'transform' || kind === 'faint') endSeals(sealing, who.index)
}

/** The foes whose Imprison stands in the client: in place since its start, and not transformed. */
function sealers(events: readonly ScriptEvent[]): PokemonRef[] {
  const sealing: Sealing = { places: new Map(), copies: new Set() }
  for (const event of events) followSeal(sealing, event)
  return [...sealing.places.values()]
}

/** The moves of the player's that a foe's Imprison seals in the client, by number: the foe's known
 * moves, and the ones that the only sealer stopped. */
function sealed(script: Pick<BattleScript, 'teams' | 'events'>): Set<number> {
  const { events } = script
  const foes = sealers(events)
  const stopped = events.flatMap((event) =>
    event.kind === 'cant' &&
    event.who.side === 'near' &&
    event.move !== undefined &&
    effectId('move', event.reason.name) === 'imprison'
      ? [gen5Move(event.move)]
      : [],
  )
  const scene = { script, at: events.length - 1 }
  const only = foes.length === 1 ? stopped : []
  return new Set(foes.flatMap((foe) => knownMoves(scene, foe, only)))
}

/** The move that Encore holds `who` to; undefined where none stands. */
function encored(events: readonly ScriptEvent[], who: PokemonRef): number | undefined {
  const at = { events, at: events.length }
  const last = stands('encore', at, who) ? selectedSince(at, who).at(-1) : undefined
  return last && gen5Move(last.move)
}

/** Whether the client bars the move numbered `move` of `who` at the end of the log, the Choice
 * lock aside. */
export function clientBars(
  script: Pick<BattleScript, 'teams' | 'events'>,
  who: PokemonRef,
): (move: number) => boolean {
  const { events } = script
  const at = { events, at: events.length }
  const taunted = stands('taunt', at, who)
  const blocked = stands('healblock', at, who)
  const gravity = fieldStands(events, 'gravity')
  const held = encored(events, who)
  const seals = sealed(script)
  const byData = (move: number): boolean => {
    const data = gen5.moves.get(nameOfNumber('move', move) ?? '')
    if (taunted && data?.category === 'Status') return true
    return (blocked && data?.flags.heal === 1) || (gravity && data?.flags.gravity === 1)
  }
  return (move) =>
    barsMove(move, at, who) ||
    seals.has(move) ||
    (held !== undefined && held !== move) ||
    byData(move)
}
