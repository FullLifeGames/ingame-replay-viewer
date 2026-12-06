// Where a battle script's Pokémon sits in Black 2's battle (#106): its party slot, the park's side
// of its side, its side's client, and the mon ID by which the battle's commands name it. Pure: the
// clients and mon IDs come from build/gen5/bw2.json's `battle`, the mon IDs by the rule of
// GetClientIDFromMonID.
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import type { PokemonRef, Side } from '../../script/types.ts'
import type { MonIds, SingleBattle } from '../bw2-numbers.ts'
import type { PartySides } from '../direct-party.ts'

/** The team index of the member of `side` that `event` sends in: a switch-in, or the end of
 * Illusion's disguise, where a member that came in under it first shows (as Gen 3's `firstLine`
 * in src/gen3/translate/context.ts reads it). Undefined for any other event. */
export function sentIn(event: ScriptEvent, side: Side): number | undefined {
  const sends = event.kind === 'switchIn' || event.kind === 'replace'
  return sends && event.who.side === side ? event.who.index : undefined
}

/** Each side's team indices in party order. The game sends out slot 0 first, so the members
 * that switch in come first, in the order they are first sent in (`sentIn`), the lead in slot 0;
 * the rest follow in team order. A log with Team Preview orders the team as the preview does
 * (@pkmn/client keeps it so), so a team index is no party slot. */
export function partyOrder(
  script: Pick<BattleScript, 'teams' | 'events'>,
): Readonly<Record<Side, readonly number[]>> {
  const order = (side: Side) => {
    const sent = script.events.flatMap((event) => {
      const index = sentIn(event, side)
      return index === undefined ? [] : [index]
    })
    const rest = script.teams[side].map((_, index) => index)
    return [...new Set([...sent, ...rest])]
  }
  return { near: order('near'), far: order('far') }
}

/** How a battle's parties start: each side's team indices in party order, and, where a party's
 * HP is not on HP_SCALE, each party slot's maximum HP. A replay's parties start in `partyOrder`;
 * a live battle's as Showdown's request and Team Preview give them (#177). */
export interface PartyStart {
  readonly order: Readonly<Record<Side, readonly number[]>>
  readonly maxHp?: Readonly<Record<Side, readonly number[]>>
}

/** The key of a battle script's Pokémon, the same for each ref to it: its side and team index. */
export const refKey = (ref: PokemonRef): string => `${ref.side} ${String(ref.index)}`

/** The party slot of a Pokémon in the party order of `partyOrder`. */
export function partySlot(
  order: Readonly<Record<Side, readonly number[]>>,
  ref: PokemonRef,
): number {
  const slot = order[ref.side].indexOf(ref.index)
  if (slot === -1) throw new Error(`no ${ref.side} Pokémon ${String(ref.index)} in the party`)
  return slot
}

/** The park's side of each battle script's side: the near side is the player's. */
export const PARK_SIDES: Readonly<Record<Side, keyof PartySides>> = {
  near: 'player',
  far: 'opponent',
}

/** A value for each of the park's sides, from the battle script's side it stands for. */
export function byParkSide<T>(of: (side: Side) => T): Record<keyof PartySides, T> {
  const sides = { [PARK_SIDES.near]: of('near'), [PARK_SIDES.far]: of('far') }
  return sides as Record<keyof PartySides, T>
}

/** The battle client of `side`: the near side is the player's client and the far side the
 * opponent's, as the single battle's setup creates them (build/gen5/bw2.json). */
export function clientOf(single: SingleBattle, side: Side): number {
  return side === 'near' ? single.clients.player : single.clients.opponent
}

/** The mon ID of `slot` in `client`'s party at the battle's start: the client's first mon ID
 * plus the slot (PokeCon_CreateClientParty). */
export function monIdOf(monIds: MonIds, client: number, slot: number): number {
  const first = monIds.firstByClient[client]
  if (first === undefined) throw new Error('the battle has no such client')
  if (!Number.isInteger(slot) || slot < 0 || slot >= monIds.perClient) {
    throw new Error(`slot ${String(slot)} lies outside the client’s mon IDs`)
  }
  return first + slot
}
