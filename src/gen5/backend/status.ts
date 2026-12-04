// The server's sequences of a status condition (#109, lane plan D6): its start by a move or by
// Toxic Orb, its cure, also on the bench (#159), its damage at the turn's end, and the turn it stops
// a move, each in the order pokebw2's src/battle/btl_server_flow.c puts it into the queue. The
// condition's value keeps its type, so the client finds the status again after a switch, and bad
// poison its mark. Pure: every number of the game comes in from build/gen5/bw2.json.
import type { StatusName } from '@pkmn/data'

import type { ScriptEvent } from '../../script/events.ts'
import type { EffectNumbers } from '../bw2-flow-numbers.ts'
import type { BattleNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { InPlace } from './battle-state.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { GEN5_STATUS } from './effect-names.ts'
import {
  battleConstant,
  effectNumber,
  type EffectScene,
  message,
  type Sequences,
  simpleHp,
} from './effect-scene.ts'
import type { Gen5Line } from './lines.ts'
import { causeId, gen5Item } from './names.ts'
import type { EventOf } from './rules.ts'

/** The line GetConditionAddMessage picks for each status. */
const ADD_LINES: Readonly<Record<StatusName, Gen5Line>> = {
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

/** SC_OP_SET_CONDITION with `status`, which replaces any other status (SetMoveCondition). */
export const setConditionOp = (
  scene: ConditionScene,
  monId: number,
  status: StatusName,
): ServerCommand => ({
  command: 'SC_OP_SET_CONDITION',
  args: [
    monId,
    battleConstant(scene, GEN5_STATUS[status].condition),
    conditionValue(scene, status),
  ],
})

/** SC_OP_CURE_CONDITION: the Pokémon has no status, with no line and no icon changed. */
export const cureOp = (monId: number): ServerCommand => ({
  command: 'SC_OP_CURE_CONDITION',
  args: [monId],
})

/** ServerControl_AddCondition: ServerDisplay_AddCondition's SC_OP_SET_CONDITION and its icon,
 * bad poison's apart, the condition's effect at the Pokémon, then `line`. */
function addCondition(
  scene: EffectScene,
  status: StatusName,
  who: InPlace,
  line: ServerCommand,
): ServerCommand[] {
  const { condition, badly } = GEN5_STATUS[status]
  const number = battleConstant(scene, condition)
  const icon = badly ? scene.numbers.effects.badlyPoisonedGauge : number
  return [
    setConditionOp(scene, who.monId, status),
    { command: 'SC_SET_GAUGE_STATUS', args: [who.monId, icon] },
    { command: 'SC_EFFECT_BY_POS', args: [who.pos, effectNumber(scene, 'addEffects', condition)] },
    line,
  ]
}

/** A status by a move, with GetConditionAddMessage's line; by Toxic Orb, with HandlerToxicOrb's
 * line and the item (through BattleHandler_AddCondition). */
function statusCommands(scene: EffectScene, event: EventOf<'status'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined) return undefined
  const { cause } = event
  if (cause === undefined) {
    return addCondition(
      scene,
      event.status,
      who,
      message(scene, ADD_LINES[event.status], [who.monId]),
    )
  }
  if (causeId('item', cause) !== 'toxicorb') return undefined
  const line = message(scene, LINES.toxicOrb, [who.monId, gen5Item(cause.name)])
  return addCondition(scene, event.status, who, line)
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

/** A cure: in silence its ops alone, else the status's own line after them. ServerControl_CureStatus
 * cures a Pokémon in place. A team's cure goes through BattleHandler_CureCondition, the one way to
 * the bench, with the line of Condition_SetCureMessage; its ServerControl_CureCondition clears the
 * icon of a Pokémon in place alone. */
function cureCommands(scene: EffectScene, event: EventOf<'cureStatus'>) {
  if (event.silent !== true && event.msg !== true) return undefined
  const benched = scene.state.inPlace(event.who) === undefined
  const monId = scene.state.monIdOf(event.who)
  const ops = cureOps(scene, monId).slice(0, benched ? 1 : undefined)
  if (event.silent === true) return ops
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

/** ServerControl_MoveFail: ServerDisplay_MoveFailMessage's line, then for sleep, paralysis and
 * freeze the condition's effect at the Pokémon, the one ServerControl_AddCondition plays. */
function cantCommands(scene: EffectScene, event: EventOf<'cant'>) {
  const { name } = event.reason
  const line = CANT_LINES[name]
  const who = scene.state.inPlace(event.who)
  if (line === undefined || who === undefined) return undefined
  const said = message(scene, line, [who.monId])
  if (!isStatus(name)) return [said]
  const effect = effectNumber(scene, 'addEffects', GEN5_STATUS[name].condition)
  return [said, { command: 'SC_EFFECT_BY_POS', args: [who.pos, effect] }]
}

/** The status sequences by the kind of event they write. */
export const STATUS_SEQUENCES = {
  status: statusCommands,
  cureStatus: cureCommands,
  effectActivate: teamCure,
  damage: statusDamage,
  cant: cantCommands,
} as const satisfies Sequences
