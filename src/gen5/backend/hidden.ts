// The Pokémon that a two-turn move takes out of sight (#225): its user, and Sky Drop's target with
// it (charge.ts). pokebw2's src/battle/btl_server_flow.c hides each with SC_SET_MON_VISIBLE and
// shows it again however the charge ends:
// - the release, and a turn on which the user could not act, a hit on itself in its confusion among
//   them: ServerControl_Fight at the move's end (`chargeEnd` of charge.ts, `brokenCharge` and
//   `shownAfter` here);
// - Sky Drop's release: ServerControl_SkyDropCheckRelease shows the target and says that it is
//   free, before the hit; the same once the user faints or leaves the field, through
//   ServerControl_ClearMonDependentEffects;
// - Gravity (BattleHandler_GravityCheck) and Smack Down (HandlerSmackDown), through
//   ServerControl_HideTurnCancel; Smack Down leaves a Sky Drop as it is.
// A Pokémon that faints or leaves is shown by no command: the next send-in draws its own. So the
// writer keeps who is hidden and who holds whom from the commands it sends, as turn-check.ts keeps
// its counts, and the conditions behind them stay unsent (charge.ts). Where the user held a target,
// ServerControl_SkyDropCheckRelease shows the user a second time; the client does nothing for a
// Pokémon that shows, so the writer sends it once. Pure: every number of the game comes in from
// build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { TextNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { BattleState } from './battle-state.ts'
import { CHARGE_STARTS, GEN5_CHARGE_LINES as LINES, SKY_DROP } from './charge-lines.ts'
import { type EffectScene, message, type Sequences } from './effect-scene.ts'
import { sameRef } from './hits.ts'
import { lineId } from './lines.ts'
import { conditionCauseId, effectId } from './names.ts'
import type { EventOf } from './rules.ts'

/** C's FALSE and TRUE as SC_SET_MON_VISIBLE's argument: whether BtlvCore_SetMonVisible hides the
 * Pokémon. */
const SHOW_MON = 0
const HIDE_MON = 1

export const showMon = (monId: number): ServerCommand => ({
  command: 'SC_SET_MON_VISIBLE',
  args: [monId, SHOW_MON],
})
export const hideMon = (monId: number): ServerCommand => ({
  command: 'SC_SET_MON_VISIBLE',
  args: [monId, HIDE_MON],
})

/** Who is out of sight, by mon ID. */
export interface HiddenMons {
  has(monId: number): boolean
  /** The Pokémon that `monId` holds in the air by Sky Drop. */
  heldBy(monId: number): number | undefined
  /** Whether `monId` is held in the air by a Sky Drop. */
  isHeld(monId: number): boolean
  /** Whether `monId`'s last hold by Sky Drop is over. */
  released(monId: number): boolean
  /** Follows the commands that one event writes. An event that hides two takes the second up with
   * the first: Sky Drop's charge. */
  follow(commands: readonly ServerCommand[]): void
}

/** The hidden Pokémon at the battle's start: none. */
export function hiddenMons(): HiddenMons {
  const hidden = new Set<number>()
  const over = new Set<number>()
  /** Sky Drop's targets by their holders. */
  const held = new Map<number, number>()
  const release = (holder: number, target: number) => {
    held.delete(holder)
    over.add(target)
  }
  /** `monId` shows or leaves: no hold on it stands. */
  const seen = (monId: number) => {
    hidden.delete(monId)
    for (const [holder, target] of held) if (target === monId) release(holder, target)
  }
  /** `monId` leaves the field: it holds nobody either. */
  const gone = (monId: number) => {
    seen(monId)
    const target = held.get(monId)
    if (target !== undefined) release(monId, target)
  }
  return {
    has: (monId) => hidden.has(monId),
    heldBy: (monId) => held.get(monId),
    isHeld: (monId) => [...held.values()].includes(monId),
    released: (monId) => over.has(monId),
    follow(commands) {
      const taken: number[] = []
      for (const { command, args } of commands) {
        const [monId = NaN, hides] = args
        if (command === 'SC_FAINT' || command === 'SC_OP_CLEAR_FOR_SWITCH') gone(monId)
        if (command !== 'SC_SET_MON_VISIBLE') continue
        if (hides === SHOW_MON) seen(monId)
        else taken.push(monId)
      }
      for (const monId of taken) hidden.add(monId)
      const [holder, target] = taken
      if (holder === undefined || target === undefined) return
      held.set(holder, target)
      over.delete(target)
    },
  }
}

/** What the sequences read: who is hidden, and the lines. */
export interface HiddenScene {
  readonly state: Pick<BattleState, 'hidden'>
  readonly numbers: { readonly text: TextNumbers }
}

/** ServerControl_SkyDropCheckRelease for the user `monId`: the target it holds shown, with the line
 * that it is free. None for a Pokémon that holds nobody. */
export function freeHeld(scene: HiddenScene, monId: number): ServerCommand[] {
  const target = scene.state.hidden.heldBy(monId)
  if (target === undefined) return []
  return [showMon(target), message(scene, LINES.freedFromSkyDrop, [target])]
}

/** ServerControl_Fight's end for the Pokémon `monId` whose charge broke: the user shown, then the
 * target it held. None for one in sight. */
export const brokenCharge = (scene: HiddenScene, monId: number): ServerCommand[] =>
  scene.state.hidden.has(monId) ? [showMon(monId), ...freeHeld(scene, monId)] : []

/** What the sequence of an event that ends its Pokémon's charge takes beside the lines. */
interface BreakScene extends HiddenScene {
  readonly state: Pick<BattleState, 'hidden' | 'inPlace' | 'hpOf'>
  readonly events: readonly ScriptEvent[]
  readonly at: number
}

/** The last two-turn move of `who` before the event, by @pkmn's Gen 5 move ID. */
function chargedBy({ events, at }: Pick<BreakScene, 'events' | 'at'>, who: PokemonRef): string {
  const last = events
    .slice(0, at)
    .findLast((one) => one.kind === 'prepare' && sameRef(one.user, who))
  return (last?.kind === 'prepare' ? effectId('move', last.move) : undefined) ?? ''
}

/** Whether the last two-turn move of `who` before the event took it into the air, and not under the
 * ground or away. */
const flies = (scene: Pick<BreakScene, 'events' | 'at'>, who: PokemonRef): boolean =>
  CHARGE_STARTS[chargedBy(scene, who)]?.hides === 'air'

/** Whether Smack Down brings `who` down: it is in the air by a charge of its own, and no Sky Drop
 * holds it or is its own (HandlerSmackDown does nothing for either). */
function smackedDown(scene: BreakScene, who: PokemonRef): boolean {
  const monId = scene.state.inPlace(who)?.monId
  if (monId === undefined || scene.state.hidden.isHeld(monId)) return false
  return chargedBy(scene, who) !== SKY_DROP && flies(scene, who)
}

/** Whether `event` ends its Pokémon's charge with no line of its own for it: the hit on itself in
 * its confusion, or Smack Down as it brings the Pokémon down. */
function endsCharge(scene: BreakScene, event: ScriptEvent): event is Ending {
  if (event.kind === 'damage') return conditionCauseId(event.cause) === 'confusion'
  if (event.kind !== 'effectStart') return false
  return effectId('move', event.effect.name) === 'smackdown' && smackedDown(scene, event.who)
}
type Ending = EventOf<'damage' | 'effectStart'>

/** What follows the commands of an event that ends its Pokémon's charge (`endsCharge`): the
 * Pokémon shown, with the one it held. None for one that the hit felled, as its faint clears it. */
export function shownAfter(scene: BreakScene, event: ScriptEvent): ServerCommand[] {
  if (!endsCharge(scene, event) || scene.state.hpOf(event.who) === 0) return []
  const who = scene.state.inPlace(event.who)
  return who === undefined ? [] : brokenCharge(scene, who.monId)
}

/** BattleHandler_GravityCheck's line for the Pokémon `monId`, shown before it where it was in the
 * air (`aloft`). */
const grounded = (scene: EffectScene, monId: number, aloft: boolean): ServerCommand[] => [
  ...(aloft ? [showMon(monId)] : []),
  message(scene, LINES.grounded, [monId]),
]

/** Gravity on the Pokémon its log line names: one that Magnet Rise held up, or one that a two-turn
 * move did. */
function gravity(scene: EffectScene, { who, effect }: EventOf<'effectActivate'>) {
  const place = who && scene.state.inPlace(who)
  if (!who || place === undefined) return undefined
  if (effectId('move', effect.name) !== 'gravity') return undefined
  return grounded(scene, place.monId, scene.state.hidden.has(place.monId) && flies(scene, who))
}

/** Whether `event` is the end of a Sky Drop on its target. */
const isSkyDropEnd = (event: ScriptEvent): event is EventOf<'effectEnd'> =>
  event.kind === 'effectEnd' && effectId('move', event.effect.name) === SKY_DROP

/** Whether `event` ends a Sky Drop whose target the writer freed already: it writes nothing. */
export const isFreedAlready = (
  { hidden, monIdOf }: Pick<BattleState, 'hidden' | 'monIdOf'>,
  event: ScriptEvent,
): boolean => isSkyDropEnd(event) && hidden.released(monIdOf(event.who))

/** The end of a Sky Drop: nothing where the release or the user's leaving freed the target already,
 * and Gravity's line for one still in the air, as the log says that end before the user's. */
function skyDropEnd(scene: EffectScene, event: EventOf<'effectEnd'>): ServerCommand[] | undefined {
  if (!isSkyDropEnd(event)) return undefined
  const monId = scene.state.monIdOf(event.who)
  if (scene.state.hidden.has(monId)) return grounded(scene, monId, true)
  return isFreedAlready(scene.state, event) ? [] : undefined
}

/** Where the freeing commands stand among the script's events. */
interface FreedScene extends HiddenScene {
  readonly state: Pick<BattleState, 'hidden' | 'monIdOf'>
  readonly events: readonly ScriptEvent[]
  readonly at: number
  readonly residual: (line: number) => boolean
}

/** The line of the log's end of the Sky Drop that held `monId`, among the turn's end lines after
 * the event at `at` and before any later catch. */
function laterEnd({ state, events, at, residual }: FreedScene, monId: number): number[] {
  const rest = events.slice(at + 1)
  const over = rest.findIndex((one) => one.kind === 'turn' || one.kind === 'prepare')
  const end = rest
    .slice(0, over === -1 ? undefined : over)
    .find((one) => isSkyDropEnd(one) && state.monIdOf(one.who) === monId)
  return end && residual(end.line) ? [end.line] : []
}

/** The log lines that `commands` of the event at `at` show besides their own: the later end of each
 * Sky Drop they free a target of. At a turn's end the log writes it after the faint that freed the
 * target, as an action of its own that writes nothing (#225). */
export function freedShows(scene: FreedScene, commands: readonly ServerCommand[]): number[] {
  const freed = lineId(scene.numbers.text, LINES.freedFromSkyDrop)
  return commands.flatMap((one) =>
    'message' in one && one.message === freed ? laterEnd(scene, one.args[0] ?? NaN) : [],
  )
}

/** The sequences of what brings a Pokémon down, by the kind of event they write. */
export const HIDDEN_SEQUENCES = {
  effectEnd: skyDropEnd,
  effectActivate: gravity,
} as const satisfies Sequences
