// The server's sequences of a status condition (#109, lane plan D6): its start by a move, by Rest
// (#162), by Toxic Orb or by Flame Orb (#202), its cure, also on the bench (#159) and by a Lum
// Berry (#162), its damage at the turn's end, and the turn it stops a move; and confusion's start,
// turns and hits (#162). A status by an ability is ability-status.ts' (#224). Each stands in the
// order pokebw2's src/battle/btl_server_flow.c puts it into the queue. The condition's value keeps
// its type, so the client finds the status again after a switch, and bad poison its mark. Confusion
// ends by its turns or by a berry, and a pinch berry that brings it goes after it (#225). Pure:
// every number of the game comes in from build/gen5/bw2.json.
import type { StatusName } from '@pkmn/data'

import type { ScriptEvent } from '../../script/events.ts'
import type { Effect, PokemonRef } from '../../script/types.ts'
import type { EffectNumbers } from '../bw2-flow-numbers.ts'
import type { BattleNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { InPlace } from './battle-state.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { GEN5_STATUS } from './effect-names.ts'
import {
  battleConstant,
  conditionOp,
  effectNumber,
  type EffectScene,
  message,
  recoverHp,
  type Sequences,
  simpleHp,
} from './effect-scene.ts'
import type { Gen5Line } from './lines.ts'
import { itemGone } from './held-item.ts'
import { sameRef } from './hits.ts'
import {
  berryBefore,
  confusingHeal,
  CONFUSION_BERRIES,
  eatenBefore,
  STATUS_BERRIES,
} from './items.ts'
import { causeId, conditionCauseId, effectId, gen5Item } from './names.ts'
import type { EventOf } from './rules.ts'

/** The line GetConditionAddMessage picks for each status. */
export const ADD_LINES: Readonly<Record<StatusName, Gen5Line>> = {
  brn: LINES.burned,
  par: LINES.paralyzed,
  slp: LINES.fellAsleep,
  frz: LINES.frozen,
  psn: LINES.poisoned,
  tox: LINES.badlyPoisoned,
}

/** The line GetConditionDamageMessage picks for the statuses that hurt at the turn's end. */
export const DAMAGE_LINES: Readonly<Partial<Record<StatusName, Gen5Line>>> = {
  psn: LINES.hurtByPoison,
  tox: LINES.hurtByPoison,
  brn: LINES.hurtByBurn,
}

/** The line ServerDisplay_MoveFailMessage puts for a move that a status or a flinch stops. */
const CANT_LINES: Readonly<Partial<Record<string, Gen5Line>>> = {
  slp: LINES.fastAsleep,
  par: LINES.fullyParalyzed,
  frz: LINES.frozenSolid,
  flinch: LINES.flinched,
}

/** Confusion's condition (BattleNumbers.constants). */
const CONFUSION = 'CONDITION_CONFUSION'

const isStatus = (name: string): name is StatusName => Object.hasOwn(GEN5_STATUS, name)

/** What a condition's op takes. */
interface ConditionScene {
  readonly numbers: {
    readonly effects: Pick<EffectNumbers, 'conditionValues'>
    readonly battle: Pick<BattleNumbers, 'constants'>
  }
}

/** The value SC_OP_SET_CONDITION carries: bad poison's, sleep's at the game's most turns, or a
 * status for good (BtlCalc_MakeStatusCondition, MakeConditionBadlyPoisoned). */
function conditionValue(scene: ConditionScene, status: StatusName): number {
  const values = scene.numbers.effects.conditionValues
  if (GEN5_STATUS[status].badly) return values.badlyPoisoned
  return status === 'slp' ? values.sleep : values.permanent
}

/** SC_OP_SET_CONDITION with `status`, which replaces any other status (SetMoveCondition); Rest's
 * sleep brings a value of its own. */
export const setConditionOp = (
  scene: ConditionScene,
  monId: number,
  status: StatusName,
  value = conditionValue(scene, status),
): ServerCommand => conditionOp(scene, monId, GEN5_STATUS[status].condition, value)

/** SC_OP_CURE_CONDITION: the Pokémon has no status, with no line and no icon changed. */
export const cureOp = (monId: number): ServerCommand => ({
  command: 'SC_OP_CURE_CONDITION',
  args: [monId],
})

/** The effect ServerControl_AddCondition plays at a Pokémon for `condition`. */
const startEffect = (scene: EffectScene, who: InPlace, condition: string): ServerCommand => ({
  command: 'SC_EFFECT_BY_POS',
  args: [who.pos, effectNumber(scene, 'addEffects', condition)],
})

/** ServerControl_AddCondition: ServerDisplay_AddCondition's SC_OP_SET_CONDITION and its icon,
 * bad poison's apart, the condition's effect at the Pokémon, then `line`. */
export function addCondition(
  scene: EffectScene,
  { status, value }: { status: StatusName; value?: number },
  who: InPlace,
  line: ServerCommand,
): ServerCommand[] {
  const { condition, badly } = GEN5_STATUS[status]
  const number = battleConstant(scene, condition)
  const icon = badly ? scene.numbers.effects.badlyPoisonedGauge : number
  return [
    setConditionOp(scene, who.monId, status, value),
    { command: 'SC_SET_GAUGE_STATUS', args: [who.monId, icon] },
    startEffect(scene, who, condition),
    line,
  ]
}

/** Whether `event` is the sleep of Rest. */
const isRest = (event: ScriptEvent | undefined): event is EventOf<'status'> =>
  event?.kind === 'status' && causeId('move', event.cause) === 'rest'

/** The event before the one at `at`, past the two lines of a berry that `who` ate: its end and the
 * cure it brought. */
function beforeBerry({ events, at }: EffectScene, who: PokemonRef): ScriptEvent | undefined {
  const last = events[at - 1]
  const cured = last?.kind === 'cureStatus' && sameRef(last.who, who)
  return cured && eatenBefore({ events, at: at - 1 }, who) ? events[at - 3] : last
}

/** Rest's heal, which HandlerRest asks for with no line once its sleep is set: the log keeps it
 * silent, right after the sleep or after the berry that ended the sleep at once. */
function restHeal(scene: EffectScene, event: EventOf<'heal'>) {
  const who = scene.state.inPlace(event.who)
  const slept = beforeBerry(scene, event.who)
  const rests = isRest(slept) && sameRef(slept.who, event.who) && event.silent === true
  return who && rests ? recoverHp(scene, event.who, event.hp, who) : undefined
}

/** The line of HandlerToxicOrb and of HandlerFlameOrb, by @pkmn's item ID. */
export const ORB_LINES: Readonly<Partial<Record<string, Gen5Line>>> = {
  toxicorb: LINES.toxicOrb,
  flameorb: LINES.flameOrb,
}

/** A status by a move, with GetConditionAddMessage's line; by Rest, with HandlerRest's turns and
 * line; by Toxic Orb or Flame Orb, with the handler's line and the item. The handlers' go through
 * BattleHandler_AddCondition. */
function statusCommands(scene: EffectScene, event: EventOf<'status'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined) return undefined
  const { cause } = event
  if (cause === undefined) {
    return addCondition(scene, event, who, message(scene, ADD_LINES[event.status], [who.monId]))
  }
  if (isRest(event)) {
    const sleep = { status: event.status, value: scene.numbers.effects.conditionValues.rest }
    return addCondition(scene, sleep, who, message(scene, LINES.restSlept, [who.monId]))
  }
  const orb = ORB_LINES[causeId('item', cause) ?? '']
  if (orb === undefined) return undefined
  return addCondition(scene, event, who, message(scene, orb, [who.monId, gen5Item(cause.name)]))
}

/** The line ServerControl_CureStatus puts for a cure the log says: woke up, thawed, or back to
 * normal. */
const cureLine = (status: StatusName): Gen5Line =>
  status === 'slp' ? LINES.wokeUp : status === 'frz' ? LINES.thawed : LINES.statusCured

/** A cure's two ops: SC_OP_CURE_CONDITION and the icon cleared to CONDITION_NONE, which
 * ServerControl_CureStatus and ServerControl_CureCondition write as a literal (the generator holds
 * both to the name). Natural Cure's, through BattleHandler_CureCondition with no line, are these
 * alone (switch-out.ts). */
export const cureOps = (
  scene: Parameters<typeof battleConstant>[0],
  monId: number,
): ServerCommand[] => [
  cureOp(monId),
  { command: 'SC_SET_GAUGE_STATUS', args: [monId, battleConstant(scene, 'CONDITION_NONE')] },
]

/** The moves that cure the user's team, each with the line its handler hands to
 * CommonCureAllyMonStatus, by @pkmn's Gen 5 move ID. */
export const TEAM_CURES: Readonly<Partial<Record<string, Gen5Line>>> = {
  healbell: LINES.bellChimed,
  aromatherapy: LINES.soothingAroma,
}

/** The line of `event`'s move when that cures a team, or undefined. */
const teamCureLine = (event: ScriptEvent): Gen5Line | undefined =>
  event.kind === 'effectActivate' ? TEAM_CURES[causeId('move', event.effect) ?? ''] : undefined

/** Heal Bell's or Aromatherapy's line, which names no Pokémon (BattleHandler_Message). */
function teamCure(scene: EffectScene, event: EventOf<'effectActivate'>) {
  const line = teamCureLine(event)
  return line && [message(scene, line, [])]
}

/** The line of sConditionCureMessages for each status, which Condition_SetCureMessage sets up. */
const HANDLER_CURE_LINES: Readonly<Record<StatusName, Gen5Line>> = {
  brn: LINES.burnHealed,
  par: LINES.paralysisCured,
  slp: LINES.wokeUp,
  frz: LINES.thawed,
  psn: LINES.poisonCured,
  tox: LINES.poisonCured,
}

/** The line of sConditionCureMessages for each status that an item cures. */
const ITEM_CURE_LINES: Readonly<Record<StatusName, Gen5Line>> = {
  brn: LINES.itemCuredBurn,
  par: LINES.itemCuredParalysis,
  slp: LINES.itemWokeUp,
  frz: LINES.itemThawed,
  psn: LINES.itemCuredPoison,
  tox: LINES.itemCuredPoison,
}

/** A cure by a berry of STATUS_BERRIES eaten on the line before (CommonUseForStatus through
 * BattleHandler_CureCondition): the ops, the status's line with the berry, then the berry used up,
 * unless it goes on to end confusion (`confusionEnd`) or Bug Bite or Pluck took it. */
function berryCure(scene: EffectScene, event: EventOf<'cureStatus'>, monId: number) {
  const eaten = berryBefore(scene, event.who)
  if (eaten === undefined || !STATUS_BERRIES.has(effectId('item', eaten.item) ?? ''))
    return undefined
  const berry = gen5Item(eaten.item)
  const next = scene.events[scene.at + 1]
  // A berry that ends confusion too goes after that end, where it comes next.
  const waits =
    CONFUSION_BERRIES.has(effectId('item', eaten.item) ?? '') &&
    isConfusionEnd(next) &&
    sameRef(next.who, event.who)
  const goes = eaten.own && !waits
  return [
    ...cureOps(scene, monId),
    message(scene, ITEM_CURE_LINES[event.status], [monId, berry]),
    ...(goes ? itemGone(scene, monId, berry) : []),
  ]
}

/** An older log's one line for a team's cure (CommonCureAllyMonStatus): the move's line, then each
 * Pokémon with a status, in the party's order, cured with the line of its status. */
function cureTeam(scene: EffectScene, event: EventOf<'cureTeam'>): ServerCommand[] | undefined {
  const line = TEAM_CURES[causeId('move', event.cause) ?? '']
  if (line === undefined) return undefined
  const cures = scene.state
    .ailing(event.who.side)
    .flatMap(({ monId, status, benched }) => [
      ...cureOps(scene, monId).slice(0, benched ? 1 : undefined),
      message(scene, HANDLER_CURE_LINES[status], [monId]),
    ])
  return [message(scene, line, []), ...cures]
}

/** A cure: in silence its ops alone, else the status's own line after them.
 * ServerControl_CureStatus cures a Pokémon in place. A team's cure goes through
 * BattleHandler_CureCondition, the one way to the bench, with the line of Condition_SetCureMessage;
 * its ServerControl_CureCondition clears the icon of a Pokémon in place alone. */
function cureCommands(scene: EffectScene, event: EventOf<'cureStatus'>) {
  if (event.silent !== true && event.msg !== true) return undefined
  const benched = scene.state.inPlace(event.who) === undefined
  const monId = scene.state.monIdOf(event.who)
  const ops = cureOps(scene, monId).slice(0, benched ? 1 : undefined)
  if (event.silent === true) return ops
  const byBerry = berryCure(scene, event, monId)
  if (byBerry !== undefined) return byBerry
  const byTeam = scene.action.slice(0, scene.index).some((one) => teamCureLine(one) !== undefined)
  const line = benched || byTeam ? HANDLER_CURE_LINES[event.status] : cureLine(event.status)
  return [...ops, message(scene, line, [monId])]
}

/** ServerControl_ConditionDamage for poison and a burn: the condition's effect at the Pokémon,
 * then ServerControl_SimpleDamageCore's HP, gauge and GetConditionDamageMessage's line. */
function statusDamage(scene: EffectScene, event: EventOf<'damage'>) {
  const name = event.cause?.kind === undefined ? event.cause?.name : undefined
  if (name === undefined || !isStatus(name)) return undefined
  const line = DAMAGE_LINES[name]
  const who = scene.state.inPlace(event.who)
  if (line === undefined || who === undefined) return undefined
  const effect = effectNumber(scene, 'damageEffects', GEN5_STATUS[name].condition)
  return [
    { command: 'SC_EFFECT_BY_POS', args: [who.pos, effect] },
    ...simpleHp(scene, event.who, event.hp, who.monId),
    message(scene, line, [who.monId]),
  ]
}

/** Whether `effect` is confusion, which the log names with no kind. */
const isConfusion = (effect: Effect | undefined) => conditionCauseId(effect) === 'confusion'

/** Whether `event` is confusion's end as the log says it with no cause. */
const isConfusionEnd = (event: ScriptEvent | undefined): event is EventOf<'effectEnd'> =>
  event?.kind === 'effectEnd' &&
  event.cause === undefined &&
  event.silent !== true &&
  isConfusion(event.effect)

/** The berry that ends the confusion of the event: eaten on the line before, or before the cure of
 * a status that the same berry brought. */
function confusionBerry({ events, at }: EffectScene, who: PokemonRef) {
  const last = events[at - 1]
  const cured = last?.kind === 'cureStatus' && sameRef(last.who, who)
  const berry = berryBefore({ events, at: cured ? at - 1 : at }, who)
  return berry && CONFUSION_BERRIES.has(effectId('item', berry.item) ?? '') ? berry : undefined
}

/** Confusion's end (ServerControl_CureCondition): SC_OP_CURE_MOVE_CONDITION, then
 * ServerControl_CheckConfusion's line when its turns are over, or the line with the berry that
 * BattleHandler_CureCondition puts, then the Pokémon's own berry used up. */
function confusionEnd(scene: EffectScene, event: EventOf<'effectEnd'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined || !isConfusionEnd(event)) return undefined
  const condition = battleConstant(scene, CONFUSION)
  const cure = { command: 'SC_OP_CURE_MOVE_CONDITION', args: [who.monId, condition] }
  const eaten = confusionBerry(scene, event.who)
  if (eaten === undefined) return [cure, message(scene, LINES.confusionOver, [who.monId])]
  const berry = gen5Item(eaten.item)
  return [
    cure,
    message(scene, LINES.itemEndedConfusion, [who.monId, berry]),
    ...(eaten.own ? itemGone(scene, who.monId, berry) : []),
  ]
}

/** The disliked pinch berry that brought the confusion of the event, used up after its line. */
function dislikedBerryGone(scene: EffectScene, monId: number): ServerCommand[] {
  const heal = confusingHeal(scene.events, scene.at)
  if (heal === undefined || !eatenBefore({ events: scene.events, at: scene.at - 1 }, heal.who)) {
    return []
  }
  return itemGone(scene, monId, gen5Item(heal.cause?.name ?? ''))
}

/** Confusion's start (ServerControl_AddCondition): the condition with no icon, its effect at the
 * Pokémon, and its line. */
function confusionStart(scene: EffectScene, event: EventOf<'effectStart'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined || event.cause !== undefined || !isConfusion(event.effect)) return undefined
  const value = scene.numbers.effects.conditionValues.confusion
  return [
    conditionOp(scene, who.monId, CONFUSION, value),
    startEffect(scene, who, CONFUSION),
    message(scene, event.fatigue === true ? LINES.fatigueConfused : LINES.becameConfused, [
      who.monId,
    ]),
    ...dislikedBerryGone(scene, who.monId),
  ]
}

/** ServerDisplay_Confused: the effect and the line before a confused Pokémon's move. */
function confused(scene: EffectScene, event: EventOf<'effectActivate'>) {
  const who = event.who && scene.state.inPlace(event.who)
  if (who === undefined || !isConfusion(event.effect)) return undefined
  return [startEffect(scene, who, CONFUSION), message(scene, LINES.confused, [who.monId])]
}

/** ServerDisplay_ConfusionDamage: the hit on itself, its HP and gauge, and the line. */
function confusionDamage(scene: EffectScene, event: EventOf<'damage'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined || !isConfusion(event.cause)) return undefined
  return [
    { command: 'SC_CONFUSION_DAMAGE', args: [who.monId] },
    ...simpleHp(scene, event.who, event.hp, who.monId),
    message(scene, LINES.hurtItself, [who.monId]),
  ]
}

/** ServerControl_MoveFail: ServerDisplay_MoveFailMessage's line, then for sleep, paralysis and
 * freeze the condition's effect at the Pokémon, the one ServerControl_AddCondition plays. */
function cantCommands(scene: EffectScene, event: EventOf<'cant'>) {
  const { name } = event.reason
  const line = CANT_LINES[name]
  const who = scene.state.inPlace(event.who)
  if (line === undefined || who === undefined) return undefined
  const said = message(scene, line, [who.monId])
  if (!isStatus(name)) return [said]
  return [said, startEffect(scene, who, GEN5_STATUS[name].condition)]
}

/** The status sequences by the kind of event they write. */
export const STATUS_SEQUENCES = {
  status: statusCommands,
  cureStatus: cureCommands,
  cureTeam,
  heal: restHeal,
  effectStart: confusionStart,
  effectEnd: confusionEnd,
  effectActivate: (scene, event) => teamCure(scene, event) ?? confused(scene, event),
  damage: (scene, event) => statusDamage(scene, event) ?? confusionDamage(scene, event),
  cant: cantCommands,
} as const satisfies Sequences
