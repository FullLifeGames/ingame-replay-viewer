// The server's sequences of an ability with its pop-up (#109, lane plan D11; #141): Intimidate, the
// abilities that show as their Pokémon comes in, Iron Barbs and Rough Skin, Poison Heal, Rain Dish
// and Ice Body, and Dry Skin in rain and sun, each in the order pokebw2's
// src/battle/handler/ability_handlers.c and src/battle/btl_server_flow.c put it into the queue.
// Intimidate's pop-up opens at its line and closes after the last drop of its run, as
// HandlerIntimidateMemberIn runs the pop-up's start, the stat change and its end; the drop itself
// is STAT_SEQUENCES' (stats.ts). The writer asks these sequences before stats.ts', which writes the
// same drop without the pop-up. Pure: every number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import {
  type EffectScene,
  inPopup,
  message,
  recoverHp,
  type Sequences,
  simpleHp,
} from './effect-scene.ts'
import type { Gen5Line } from './lines.ts'
import { causeId, effectId } from './names.ts'
import type { EventOf } from './rules.ts'
import { STAT_SEQUENCES } from './stats.ts'

const isIntimidate = (event: ScriptEvent | undefined): event is EventOf<'ability'> =>
  event?.kind === 'ability' && effectId('ability', event.ability) === 'intimidate'

/** A drop of Intimidate's run: a stat change with no cause of the log on the other side than the
 * holder's. */
const inRun = (holder: EventOf<'ability'>, event: ScriptEvent | undefined) =>
  event?.kind === 'statChange' && event.cause === undefined && event.who.side !== holder.who.side

/** The Intimidate whose run holds the stat change at `at`, if one does. */
function runHolder(events: readonly ScriptEvent[], at: number): EventOf<'ability'> | undefined {
  let start = at
  while (events[start - 1]?.kind === 'statChange') start -= 1
  const holder = events[start - 1]
  const run = isIntimidate(holder) && events.slice(start, at + 1).every((e) => inRun(holder, e))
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

/** Intimidate's line: the pop-up opens, and closes at once when no drop follows. An ability that
 * shows as its Pokémon comes in has its own sequence; every other ability's line has none here. */
function ability(scene: EffectScene, event: EventOf<'ability'>): ServerCommand[] | undefined {
  if (!isIntimidate(event)) return shown(scene, event)
  const holder = scene.state.inPlace(event.who)
  if (holder === undefined) return undefined
  const open = { command: 'SC_ABILITY_POPUP_IN', args: [holder.monId] }
  if (inRun(event, scene.events[scene.at + 1])) return [open]
  return [open, { command: 'SC_ABILITY_POPUP_OUT', args: [holder.monId] }]
}

/** A drop of Intimidate's run: ServerDisplay_StatChange's commands through
 * BattleHandler_StatChange, then after the run's last drop the holder's pop-up closes. */
function statChange(scene: EffectScene, event: EventOf<'statChange'>) {
  const run = runHolder(scene.events, scene.at)
  const holder = run && scene.state.inPlace(run.who)
  const drop = STAT_SEQUENCES.statChange(scene, event)
  if (run === undefined || holder === undefined || drop === undefined) return undefined
  if (inRun(run, scene.events[scene.at + 1])) return drop
  return [...drop, { command: 'SC_ABILITY_POPUP_OUT', args: [holder.monId] }]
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

/** Dry Skin in sun (HandlerDrySkinWeather): the pop-up's start, BattleHandler_Damage's HP and
 * gauge with no line, and the pop-up's end. */
function drySkinSun(scene: EffectScene, event: EventOf<'damage'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined || causeId('ability', event.cause) !== 'dryskin') return undefined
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
  damage: (scene, event) => roughSkin(scene, event) ?? drySkinSun(scene, event),
  heal: popupHeal,
} as const satisfies Sequences
