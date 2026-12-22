// What the game holds of a battle script's Pokémon while a Gen 5 replay plays (#107, #108, lane
// plan D1, D5, D6, D13): which of them stand in the battle's places, by which mon ID and position
// the commands name them, and the HP the game shows for each. The places follow the party state
// (party-state.ts): each side's Pokémon in place, fainted or not, one in a single and two in a
// double, at the positions the battle style's setup gives (#167). Every Pokémon keeps the mon ID of
// its start slot through every swap, as PokeCon_CreateClientParty gives it once. The real Pokémon
// behind Illusion's disguise answers for the disguise's Pokémon, by its mon ID and its HP, until it
// leaves (lane plan D8). Every Pokémon starts at HP_SCALE, or at the maximum HP that the start
// gives its slot, a replay's real one (real-hp.ts) or the live player's own (#177), and each HP
// change runs from the game's HP to the logged one on that scale. A status stays with the game's
// Pokémon through a switch, so the state keeps the one that the log's events gave it. A send-in
// takes it to the log's where that differs: a disguise can have left another (#159), and Gen 1 and
// 2 turn bad poison into poison on a switch (#162). The state also keeps whose SC_FAINT went out,
// as the server's `faintRecorded` does, by mon ID: the record stays with the Pokémon wherever it
// stands (#202). Who is out of sight follows the same commands (hidden.ts, #225), and so does whose
// Imprison stands (seals.ts, #226). Pure: the clients and mon IDs come from build/gen5/bw2.json's
// `battle`.
import type { StatusName } from '@pkmn/data'

import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import { HP_SCALE, scaleHp } from '../../script/hp-scale.ts'
import { logLine } from '../../script/lines.ts'
import type { HpFraction, PlacedRef, PokemonRef, Side } from '../../script/types.ts'
import { battlePos } from '../battle-mons.ts'
import type { BattleNumbers, BattleSetup } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { hiddenMons, type HiddenMons } from './hidden.ts'
import { type PartyState, partyState, speciesOf } from './party-state.ts'
import type { EventOf } from './rules.ts'
import { imprisonSeals, isSeal, type Seals } from './seals.ts'
import {
  clientOf,
  frontCount,
  monIdOf,
  partyOrder,
  type PartyStart,
  partySlot,
  refKey,
  setupOf,
} from './slots.ts'

/** A Pokémon in one of the battle's places: the mon ID and the position the commands name. */
export interface InPlace {
  readonly monId: number
  readonly pos: number
}

/** What a send-in names: the side's client, the incoming Pokémon's party slot before the swap,
 * the position index in the client it comes into, and the Pokémon it sends back, in place until
 * then; none after a faint. */
export interface SendIn {
  readonly client: number
  readonly slot: number
  readonly index: number
  readonly out?: InPlace & { readonly ref: PokemonRef }
}

/** A Pokémon in place with HP left (`standing`). */
export type Standing = InPlace & { readonly ref: PokemonRef }

/** A Pokémon with a status, and whether it stands on the bench. */
interface Ailing {
  readonly monId: number
  readonly status: StatusName
  readonly benched: boolean
}

export interface BattleState {
  /** `ref`'s mon ID and position when it stands in the game's place, else undefined. */
  inPlace(ref: PokemonRef): InPlace | undefined
  /** `ref`'s mon ID, in place or on the bench. */
  monIdOf(ref: PokemonRef): number
  /** `ref`'s place, which the event of log line `line` names; throws by name when the game does
   * not hold `ref` in place (lane plan D1). */
  placed(ref: PokemonRef, line: number): InPlace
  /** The Pokémon that a move at `ref` aims at (party-state.ts). */
  targetOf(ref: PlacedRef): PokemonRef
  /** Follows a switch-in after the leads; throws by name where the game's party cannot. */
  sendIn(event: EventOf<'switchIn'>): SendIn
  /** The Pokémon that a two-turn move took out of sight (hidden.ts). */
  readonly hidden: Pick<HiddenMons, 'has' | 'heldBy' | 'isHeld' | 'released'>
  /** Whose Imprison stands in the client (seals.ts). */
  readonly seals: Seals
  /** The foe in place that a move of `side`'s meets first: the first one with HP left, else the
   * one in the first place, which fell. */
  opposing(side: Side): PokemonRef
  /** Follows the commands that one event writes: an SC_FAINT fells the Pokémon it names,
   * SC_SET_MON_VISIBLE hides or shows one, and an Imprison ends by its command. */
  sent(commands: readonly ServerCommand[]): void
  /** Whether the SC_FAINT of the game's Pokémon for `ref` went out since it last came in. */
  fallen(ref: PokemonRef): boolean
  /** Follows an event that names a Pokémon. After a faint its HP is 0, and it stays in place until
   * the next send-in. After a disguise's end the real Pokémon plays as the disguise's until it
   * leaves. A status and its cure change the one the game holds, any other event nothing. */
  follow(event: ScriptEvent): void
  /** `ref`'s species as the log writes it, its forme included. */
  speciesOf(ref: PokemonRef): string
  /** The HP the game shows for `ref`, on the scale. */
  hpOf(ref: PokemonRef): number
  /** The logged HP `after` on `ref`'s scale. */
  hpOn(ref: PokemonRef, after: HpFraction): number
  /** The battle client of `side`, as the setup of the battle's style creates it. */
  clientOf(side: Side): number
  /** The side's party in the game's order, by mon ID. */
  partyMonIds(side: Side): number[]
  /** The side's Pokémon with a status, in the game's party order. */
  ailing(side: Side): Ailing[]
  /** The Pokémon in place with HP left, in the order pokebw2's BtlFlowMonIter walks them: by
   * client, then by position index in the client. */
  standing(): Standing[]
  /** The command that takes `ref`'s HP in the game to `after` on the scale (SC_OP_SUBTRACT_HP or
   * SC_OP_ADD_HP, as ServerDisplay_DecreaseHP and ServerDisplay_SimpleHP send them), and the
   * game's HP with it; undefined when the HP stays. */
  hpTo(ref: PokemonRef, after: HpFraction): ServerCommand | undefined
  /** Takes the status the game holds for `ref` to `after`, and says whether it held another: a
   * disguise left it one, or Gen 1 and 2 turned bad poison into poison on a switch (#162). */
  statusTo(ref: PokemonRef, after: StatusName | undefined): boolean
}

/** The status the game holds for each Pokémon of `party`, whose sides hold `fronts` Pokémon in
 * place; a faint clears it (Clear_ForFainted), and so does a cure of its team. */
function gameStatuses(party: PartyState, fronts: number) {
  const held = new Map<string, StatusName | undefined>()
  const keyOf = (ref: PokemonRef) => refKey(party.gameRef(ref))
  return {
    follow(event: ScriptEvent) {
      if (event.kind === 'status') held.set(keyOf(event.who), event.status)
      if (event.kind === 'cureStatus' || event.kind === 'faint') held.delete(keyOf(event.who))
      if (event.kind !== 'cureTeam') return
      const { side } = event.who
      for (const index of party.order(side)) held.delete(refKey({ side, index }))
    },
    ailing: (side: Side, monIdAt: (ref: PokemonRef) => number) =>
      party.order(side).flatMap((index, slot): Ailing[] => {
        const ref = { side, index }
        const status = held.get(refKey(ref))
        const benched = slot >= fronts
        return status === undefined ? [] : [{ monId: monIdAt(ref), status, benched }]
      }),
    to: (ref: PokemonRef, after: StatusName | undefined) => {
      const before = held.get(keyOf(ref))
      held.set(keyOf(ref), after)
      return before !== after
    },
  }
}

/** The HP the game holds for each Pokémon of `party`, on its scale: the maximum HP that `parties`
 * gives its slot, else HP_SCALE. */
function gameHps(party: PartyState, parties: PartyStart) {
  const held = new Map<string, number>()
  const keyOf = (ref: PokemonRef) => refKey(party.gameRef(ref))
  const scaleOf = (ref: PokemonRef) => {
    const game = party.gameRef(ref)
    return parties.maxHp?.[game.side][partySlot(parties.order, game)] ?? HP_SCALE
  }
  const of = (ref: PokemonRef) => held.get(keyOf(ref)) ?? scaleOf(ref)
  return {
    of,
    on: (ref: PokemonRef, after: HpFraction) => scaleHp(after, scaleOf(ref)),
    faint: (ref: PokemonRef) => held.set(keyOf(ref), 0),
    /** Takes the HP of `ref`, the game's `monId`, to `after`: `BattleState.hpTo`. */
    to(ref: PokemonRef, after: HpFraction, monId: number): ServerCommand | undefined {
      const from = of(ref)
      const to = scaleHp(after, scaleOf(ref))
      held.set(keyOf(ref), to)
      if (to === from) return undefined
      const command = to < from ? 'SC_OP_SUBTRACT_HP' : 'SC_OP_ADD_HP'
      return { command, args: [monId, Math.abs(from - to)] }
    },
  }
}

/** The Pokémon whose SC_FAINT went out, by mon ID (the server's `faintRecorded`), until one comes
 * in again. */
function gameFallen() {
  const held = new Set<number | undefined>()
  return {
    sent: (commands: readonly ServerCommand[]): void => {
      for (const { command, args } of commands) if (command === 'SC_FAINT') held.add(args[0])
    },
    has: (monId: number) => held.has(monId),
    back: (monId: number) => held.delete(monId),
  }
}

/** Refuses the Pokémon `name`, which log line `line` names and the game does not hold in place. */
function refuseOffPlace(name: string, line: number): never {
  throw new Error(`${logLine(line)}: the log names ${name}, which the game does not hold in place`)
}

/** The Pokémon in place with HP left, in the order BtlFlowMonIter walks them: by client, then by
 * position index in the client. */
function standingOf(
  party: PartyState,
  setup: BattleSetup,
  placeOf: (ref: PokemonRef, index: number) => InPlace,
  hpOf: (ref: PokemonRef) => number,
): Standing[] {
  const sides = (['near', 'far'] as const).toSorted(
    (a, b) => clientOf(setup, a) - clientOf(setup, b),
  )
  return sides.flatMap((side) =>
    party
      .order(side)
      .slice(0, frontCount(setup))
      .flatMap((index, at) => {
        const ref = { side, index }
        return hpOf(ref) > 0 ? [{ ...placeOf(ref, at), ref }] : []
      }),
  )
}

/** The first Pokémon of side `foes` among those `standing`, else the one in its first place. */
function opposingOf(party: PartyState, standing: readonly Standing[], foes: Side): PokemonRef {
  const first = standing.find(({ ref }) => ref.side === foes)
  return first?.ref ?? { side: foes, index: party.order(foes)[0] ?? 0 }
}

/** What `event` changes in who stands where and who has fainted. */
function followParty(party: PartyState, hps: { faint(ref: PokemonRef): void }, event: ScriptEvent) {
  if (event.kind === 'replace') party.alias(event)
  if (event.kind === 'swap') party.swap(event)
  if (event.kind !== 'faint') return
  party.faint(event.who)
  hps.faint(event.who)
}

/** The state of `script`'s Pokémon at the battle's start, its parties as `parties` start, at the
 * positions of the setup of its style (a double's where the script is one). */
export function battleState(
  script: Pick<BattleScript, 'teams' | 'events' | 'preview' | 'doubles' | 'gen'>,
  battle: Pick<BattleNumbers, 'single' | 'double' | 'monIds'>,
  parties: PartyStart = { order: partyOrder(script) },
): BattleState {
  const start = parties.order
  const setup = setupOf(battle, script.doubles !== undefined)
  const party = partyState(script, start, frontCount(setup))
  const hps = gameHps(party, parties)
  const statuses = gameStatuses(party, frontCount(setup))
  const fell = gameFallen()
  const hidden = hiddenMons()
  const seals = imprisonSeals()
  const monIdAt = (ref: PokemonRef) =>
    monIdOf(battle.monIds, clientOf(setup, ref.side), partySlot(start, ref))
  const monIdOfRef = (ref: PokemonRef) => monIdAt(party.gameRef(ref))
  const placeOf = (ref: PokemonRef, index: number): InPlace => ({
    monId: monIdOfRef(ref),
    pos: battlePos(setup, clientOf(setup, ref.side), index),
  })
  const inPlace = (ref: PokemonRef, index = party.placed(ref)) =>
    index === undefined ? undefined : placeOf(ref, index)
  const standing = () => standingOf(party, setup, placeOf, hps.of)
  return {
    inPlace,
    monIdOf: monIdOfRef,
    placed: (ref, line) => inPlace(ref) ?? refuseOffPlace(speciesOf(script, ref), line),
    targetOf: (ref) => party.targetOf(ref),
    sendIn(event) {
      const { slot, index, out } = party.sendIn(event)
      // The Pokémon in whose likeness a Zoroark fainted comes in under the mon ID that fell.
      fell.back(monIdAt(event.who))
      const client = clientOf(setup, event.who.side)
      const back = out && { ...placeOf(out, index), ref: out }
      return { client, slot, index, ...(back && { out: back }) }
    },
    hidden,
    seals,
    opposing: (side) => opposingOf(party, standing(), side === 'near' ? 'far' : 'near'),
    sent(commands) {
      fell.sent(commands)
      hidden.follow(commands)
      seals.sent(commands)
    },
    fallen: (ref) => fell.has(monIdOfRef(ref)),
    follow(event) {
      statuses.follow(event)
      if (event.kind === 'transform' || isSeal(event)) seals.follow(event, monIdOfRef(event.who))
      followParty(party, hps, event)
    },
    speciesOf: (ref) => speciesOf(script, ref),
    hpOf: hps.of,
    clientOf: (side) => clientOf(setup, side),
    partyMonIds: (side) => party.order(side).map((index) => monIdAt({ side, index })),
    ailing: (side) => statuses.ailing(side, monIdAt),
    standing,
    hpOn: hps.on,
    hpTo: (ref, after) => hps.to(ref, after, monIdOfRef(ref)),
    statusTo: statuses.to,
  }
}
