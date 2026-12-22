// The server's sequences of an ability with its pop-up (#109, lane plan D11; #141): Intimidate, the
// abilities that show as their Pokémon comes in, Iron Barbs and Rough Skin, Poison Heal, Rain Dish
// and Ice Body, Dry Skin in rain and sun, and Trace and Clear Body (#162), each in the order
// pokebw2's src/battle/handler/ability_handlers.c and src/battle/btl_server_flow.c put it into the
// queue.
// Intimidate's pop-up opens at its line and closes after the last drop of its run, as
// HandlerIntimidateMemberIn runs the pop-up's start, the stat change and its end; the drop itself
// is STAT_SEQUENCES' (stats.ts). Inside the run, Defiant answers a drop with its own pop-up around
// its raise, and a foe behind a doll gets the line that it is not affected (#225). The writer asks
// these sequences before stats.ts', which writes the same drop without the pop-up. Pure: every
// number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { popupRaise, raised, raiseShows } from './ability-raises.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import {
  type EffectScene,
  inPopup,
  message,
  recoverHp,
  type Sequences,
  simpleHp,
} from './effect-scene.ts'
import { type Gen5Line, GEN5_LINES } from './lines.ts'
import { causeId, effectId, gen5Ability } from './names.ts'
import type { EventOf } from './rules.ts'
import { STAT_SEQUENCES } from './stats.ts'

/** Intimidate as its holder comes in; one that Trace copied is Trace's line. */
const isIntimidate = (event: ScriptEvent | undefined): event is EventOf<'ability'> =>
  event?.kind === 'ability' &&
  event.cause === undefined &&
  effectId('ability', event.ability) === 'intimidate'

/** The abilities that keep every stat through HandlerClearBodyGuard, by @pkmn's ability ID. */
export const STAT_GUARDS: ReadonlySet<string> = new Set(['clearbody', 'whitesmoke'])

/** Whether `event` is a drop that an ability of STAT_GUARDS kept off. */
const isKept = (event: ScriptEvent | undefined): event is EventOf<'fail'> =>
  event?.kind === 'fail' && STAT_GUARDS.has(causeId('ability', event.cause) ?? '')

/** An event that Intimidate's run can hold as its answer to one foe: a drop, one kept off, or a
 * foe behind a doll. */
const isDrop = (
  event: ScriptEvent | undefined,
): event is EventOf<'statChange' | 'fail' | 'immune'> =>
  (event?.kind === 'statChange' && event.cause === undefined) ||
  (event?.kind === 'immune' && event.cause === undefined) ||
  isKept(event)

/** Whether the event at `at` is Defiant's line with its raise after it: HandlerDefiant answers a
 * drop as it is applied (BTL_EVENT_STAT_CHANGE_APPLIED), inside the run. */
function isDefiance(events: readonly ScriptEvent[], at: number): boolean {
  const event = events[at]
  const defiant = event?.kind === 'ability' && effectId('ability', event.ability) === 'defiant'
  return defiant && raiseShows(events, at).length > 0
}

/** Whether the event at `at` belongs to the run of the holder's Intimidate: Defiant's line, or an
 * answer of a foe: a stat change with no cause of the log, a failure by an ability of STAT_GUARDS
 * or an immunity with no cause, on the other side than the holder's. */
function inRun(holder: EventOf<'ability'>, events: readonly ScriptEvent[], at: number): boolean {
  const event = events[at]
  return isDefiance(events, at) || (isDrop(event) && event.who.side !== holder.who.side)
}

/** The Intimidate whose run holds the event at `at`, if one does. */
function runHolder(events: readonly ScriptEvent[], at: number): EventOf<'ability'> | undefined {
  let start = at
  while (isDrop(events[start - 1]) || isDefiance(events, start - 1)) start -= 1
  const holder = events[start - 1]
  if (!isIntimidate(holder)) return undefined
  const run = events.slice(start, at + 1).every((_, past) => inRun(holder, events, start + past))
  return run ? holder : undefined
}

/** The lines of the abilities that show as their Pokémon comes in, by @pkmn's ability ID:
 * HandlerMoldBreakerMemberIn's, which it picks for Mold Breaker, Teravolt and Turboblaze, and
 * HandlerPressureMemberIn's. */
export const SHOWN: Readonly<Partial<Record<string, Gen5Line>>> = {
  moldbreaker: LINES.moldBreaker,
  teravolt: LINES.teravolt,
  turboblaze: LINES.turboblaze,
  pressure: LINES.pressure,
}

/** The line of an ability that shows by itself, with no cause of the log; a lead's comes before
 * the first turn, where the game plays it (rules.ts). HandlerMoldBreakerMemberIn and
 * HandlerPressureMemberIn run the pop-up's start, a BTL_HANDLER_MESSAGE with the line and the
 * holder, and the pop-up's end. */
function shown(scene: EffectScene, event: EventOf<'ability'>): ServerCommand[] | undefined {
  const holder = scene.state.inPlace(event.who)
  const id = event.cause === undefined ? effectId('ability', event.ability) : undefined
  const line = id === undefined ? undefined : SHOWN[id]
  if (holder === undefined || line === undefined) return undefined
  return inPopup(holder.monId, [message(scene, line, [holder.monId])])
}

/** Trace (HandlerTrace through BattleHandler_AbilityChange): the pop-up, the ability changed on the
 * screen, the line with the Pokémon traced and its ability, the holder's ability, then the pop-up's
 * end, which the server puts twice. */
function trace(scene: EffectScene, event: EventOf<'ability'>): ServerCommand[] | undefined {
  const holder = scene.state.inPlace(event.who)
  const traced = event.source && scene.state.inPlace(event.source)
  if (holder === undefined || traced === undefined) return undefined
  const ability = gen5Ability(event.ability)
  const { monId } = holder
  return [
    ...inPopup(monId, [
      { command: 'SC_CHANGE_ABILITY', args: [monId, ability] },
      message(scene, LINES.traced, [traced.monId, ability]),
      { command: 'SC_OP_CHANGE_ABILITY', args: [monId, ability] },
    ]),
    { command: 'SC_ABILITY_POPUP_OUT', args: [monId] },
  ]
}

/** Intimidate's line: the pop-up opens, and closes at once when no drop follows. An ability that
 * shows as its Pokémon comes in has its own sequence; every other ability's line has none here. */
function ability(scene: EffectScene, event: EventOf<'ability'>): ServerCommand[] | undefined {
  if (causeId('ability', event.cause) === 'trace') return trace(scene, event)
  // Defiant's raise ends the run when it answers the run's last drop.
  const raise = popupRaise(scene, event)
  if (raise !== undefined) return [...raise, ...(runEnd({ ...scene, at: scene.at + 1 }) ?? [])]
  if (!isIntimidate(event)) return shown(scene, event)
  const holder = scene.state.inPlace(event.who)
  if (holder === undefined) return undefined
  const open = { command: 'SC_ABILITY_POPUP_IN', args: [holder.monId] }
  if (inRun(event, scene.events, scene.at + 1)) return [open]
  return [open, { command: 'SC_ABILITY_POPUP_OUT', args: [holder.monId] }]
}

/** What ends Intimidate's run after the scene's event: the end of the holder's pop-up after the
 * run's last event, nothing before it; undefined outside a run. */
function runEnd({ events, at, state }: EffectScene): ServerCommand[] | undefined {
  const run = runHolder(events, at)
  const holder = run && state.inPlace(run.who)
  if (run === undefined || holder === undefined) return undefined
  if (inRun(run, events, at + 1)) return []
  return [{ command: 'SC_ABILITY_POPUP_OUT', args: [holder.monId] }]
}

/** A drop of Intimidate's run: ServerDisplay_StatChange's commands through
 * BattleHandler_StatChange, then after the run's last drop the holder's pop-up closes. */
function statChange(scene: EffectScene, event: EventOf<'statChange'>) {
  const end = runEnd(scene)
  // Defiant's raise is written at its line.
  if (end === undefined || isDefiance(scene.events, scene.at - 1)) return raised(scene, event)
  const drop = STAT_SEQUENCES.statChange(scene, event)
  return drop && [...drop, ...end]
}

/** A foe behind a doll (ServerControl_StatChangeCore, for a change that shows its failure): the
 * line that it is not affected. Outside a run the move's own immunity has its sequence (hits.ts). */
function unaffected(scene: EffectScene, event: EventOf<'immune'>): ServerCommand[] | undefined {
  const end = runEnd(scene)
  const who = scene.state.inPlace(event.who)
  if (end === undefined || who === undefined) return undefined
  return [message(scene, GEN5_LINES.doesNotAffect, [who.monId]), ...end]
}

/** HandlerClearBodyGuard: the pop-up of the Pokémon that keeps its stats, with the line; after
 * Intimidate's the end of its pop-up, which this one stands in. */
function statsKept(scene: EffectScene, event: EventOf<'fail'>): ServerCommand[] | undefined {
  const who = scene.state.inPlace(event.who)
  if (who === undefined || !isKept(event)) return undefined
  const kept = inPopup(who.monId, [message(scene, LINES.statsKept, [who.monId])])
  return [...kept, ...(runEnd(scene) ?? [])]
}

/** The abilities that hurt an attacker through HandlerRoughSkin: Rough Skin and Iron Barbs. */
export const ROUGH_SKIN: ReadonlySet<string> = new Set(['roughskin', 'ironbarbs'])

/** Rough Skin and Iron Barbs (HandlerRoughSkin through BattleHandler_Damage with its pop-up): the
 * holder's pop-up around ServerControl_SimpleDamageCore's HP, gauge and the handler's line for
 * the attacker. */
function roughSkin(scene: EffectScene, event: EventOf<'damage'>) {
  const who = scene.state.inPlace(event.who)
  const holder = event.source && scene.state.inPlace(event.source)
  const id = causeId('ability', event.cause)
  if (who === undefined || holder === undefined || !ROUGH_SKIN.has(id ?? '')) return undefined
  return inPopup(holder.monId, [
    ...simpleHp(scene, event.who, event.hp, who.monId),
    message(scene, LINES.ironBarbs, [who.monId]),
  ])
}

/** The abilities that hurt their holder in sun through the pop-up and no line: Dry Skin
 * (HandlerDrySkinWeather) and Solar Power (HandlerSolarPowerWeather). */
export const SUN_DAMAGE: ReadonlySet<string> = new Set(['dryskin', 'solarpower'])

/** Dry Skin and Solar Power in sun: the pop-up's start, BattleHandler_Damage's HP and gauge with no
 * line, and the pop-up's end. */
function sunDamage(scene: EffectScene, event: EventOf<'damage'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined || !SUN_DAMAGE.has(causeId('ability', event.cause) ?? '')) return undefined
  return inPopup(who.monId, simpleHp(scene, event.who, event.hp, who.monId))
}

/** The abilities that heal through BattleHandler_RecoverHP with the pop-up and no line:
 * HandlerPoisonHeal's, HandlerDrySkinWeather's in rain, and HandlerRainDish's and HandlerIceBody's
 * through CommonWeatherRecoveryAbility. */
export const POPUP_HEALS: ReadonlySet<string> = new Set([
  'poisonheal',
  'dryskin',
  'raindish',
  'icebody',
])

/** A heal of POPUP_HEALS: the pop-up around ServerControl_RecoverHPCore's effect, HP and gauge,
 * with no line. The writer asks absorb.ts first, which plays Dry Skin's heal from a Water move. */
function popupHeal(scene: EffectScene, event: EventOf<'heal'>) {
  const who = scene.state.inPlace(event.who)
  const id = causeId('ability', event.cause)
  if (who === undefined || !POPUP_HEALS.has(id ?? '')) return undefined
  return inPopup(who.monId, recoverHp(scene, event.who, event.hp, who))
}

/** The abilities' sequences by the kind of event they write. */
export const ABILITY_SEQUENCES = {
  ability,
  statChange,
  immune: unaffected,
  fail: statsKept,
  damage: (scene, event) => roughSkin(scene, event) ?? sunDamage(scene, event),
  heal: popupHeal,
} as const satisfies Sequences
