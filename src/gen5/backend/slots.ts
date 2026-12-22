// Where a battle script's Pokémon sits in Black 2's battle (#106): its party slot, the park's side
// of its side, its side's client, the setup of its battle's style (#167), and the mon ID by which
// the battle's commands name it. Pure: the setups, clients and mon IDs come from
// build/gen5/bw2.json's `battle`, the mon IDs by the rule of GetClientIDFromMonID.
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import type { PokemonRef, Side } from '../../script/types.ts'
import type { BattleNumbers, BattleSetup, MonIds } from '../bw2-numbers.ts'
import type { PartySides } from '../direct-party.ts'
import type { Outcomes } from './rules.ts'

/** The team index of the member of `side` that `event` sends in: a switch-in, or the end of
 * Illusion's disguise, where a member that came in under it first shows (as Gen 3's `firstLine`
 * in src/gen3/translate/context.ts reads it). Undefined for any other event. */
export function sentIn(event: ScriptEvent, side: Side): number | undefined {
  const sends = event.kind === 'switchIn' || event.kind === 'replace'
  return sends && event.who.side === side ? event.who.index : undefined
}

/** Whether `side` brings fewer members than Team Preview shows, as a VGC side brings four of
 * six: its `|teamsize|` is below the preview's count (#167, lane plan D8). */
export function bringsFewer(script: Pick<BattleScript, 'events' | 'preview'>, side: Side): boolean {
  const shown = script.preview?.[side].length ?? 0
  return script.events.some(
    (event) => event.kind === 'teamSize' && event.side === side && event.size < shown,
  )
}

/** Each side's team indices in party order. The game sends out slot 0 first, and in a double
 * slot 1 beside it, so the members that switch in come first, in the order they are first sent
 * in (`sentIn`), the leads in front; the rest follow in team order, but for a side that brings
 * fewer than Team Preview shows (`bringsFewer`), whose party holds the members sent in alone. A
 * log with Team Preview orders the team as the preview does (@pkmn/client keeps it so), so a team
 * index is no party slot. */
export function partyOrder(
  script: Pick<BattleScript, 'teams' | 'events' | 'preview'>,
): Readonly<Record<Side, readonly number[]>> {
  const order = (side: Side) => {
    const sent = script.events.flatMap((event) => {
      const index = sentIn(event, side)
      return index === undefined ? [] : [index]
    })
    const rest = bringsFewer(script, side) ? [] : script.teams[side].map((_, index) => index)
    return [...new Set([...sent, ...rest])]
  }
  return { near: order('near'), far: order('far') }
}

/** How a battle's parties start: each side's team indices in party order, where a party's HP is
 * not on HP_SCALE each party slot's maximum HP, in a live battle the moves the client holds for the
 * foe's party (shown-moves.ts, #226), and the outcomes of the lines that end a disguise of the
 * player's own Zoroark (own-illusion.ts, #199). A replay's parties start in `partyOrder`; a live
 * battle's as Showdown's request and Team Preview give them (#177). */
export interface PartyStart {
  readonly order: Readonly<Record<Side, readonly number[]>>
  readonly maxHp?: Readonly<Record<Side, readonly number[]>>
  readonly illusions?: Outcomes
  readonly farMoves?: readonly (readonly string[])[]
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

/** The setup of a battle's style: the double's (BtlMain_SetupAloneDouble) for a double, else the
 * single's (#167). */
export function setupOf(
  battle: Pick<BattleNumbers, 'single' | 'double'>,
  doubles: boolean,
): BattleSetup {
  return doubles ? battle.double : battle.single
}

/** The battle client of `side`: the near side is the player's client and the far side the
 * opponent's, as the setup creates them; a double's are the single's (build/gen5/bw2.json). */
export function clientOf(setup: BattleSetup, side: Side): number {
  return side === 'near' ? setup.clients.player : setup.clients.opponent
}

/** The count of Pokémon each side holds in place in `setup`: the positions of the player's
 * client, one in a single and two in a double. */
export function frontCount(setup: BattleSetup): number {
  return setup.posClientIds.filter((id) => id === setup.clients.player).length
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
