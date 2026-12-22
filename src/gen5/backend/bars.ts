// The sequences of the conditions that Black 2's menu bars (#226): Torment, Disable, Heal Block and
// Imprison as they start, the ends of the first three, a Mental Herb that ends Torment or Disable,
// and the line of a move that Disable, Heal Block, Imprison or Gravity stops (Torment has none).
// Each stands in the order pokebw2's src/battle/btl_server_flow.c and the handlers put it into the
// queue. Gravity's start and end are a field effect's (field-effects.ts); the end of Imprison, which
// the log never writes, is its user's leaving (traps.ts). Pure: every number of the game comes in
// from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_BAR_LINES as LINES } from './bar-lines.ts'
import { movesOf } from './conditions.ts'
import { conditionOp, type EffectScene, inPopup, message, type Sequences } from './effect-scene.ts'
import { itemGone } from './held-item.ts'
import { sameRef } from './hits.ts'
import type { Gen5Line } from './lines.ts'
import { effectId, gen5Item, gen5Move } from './names.ts'
import type { EventOf } from './rules.ts'
import { refKey } from './slots.ts'
import { type Counted, cureBeforeEnd } from './turn-check.ts'

/** Whether `event` is the start of Imprison, which names its user. */
const isSeal = (event: ScriptEvent): event is EventOf<'effectStart'> =>
  event.kind === 'effectStart' && effectId('move', event.effect.name) === 'imprison'

/** The Pokémon that used Imprison before the event at `at` and have neither come in again nor
 * fainted since. One that left stays among them: a caller asks whether it stands in place. */
function sealers(events: readonly ScriptEvent[], at: number): PokemonRef[] {
  const found = new Map<string, PokemonRef>()
  for (const event of events.slice(0, at)) {
    if (isSeal(event)) found.set(refKey(event.who), event.who)
    if (event.kind === 'switchIn' || event.kind === 'faint') found.delete(refKey(event.who))
  }
  return [...found.values()]
}

/** Whether `who` seals its foes' moves as the event at `at` comes: its Imprison stands. */
export const isSealing = (events: readonly ScriptEvent[], at: number, who: PokemonRef): boolean =>
  sealers(events, at).some((one) => sameRef(one, who))

/** HandlerImprison through ServerControl_FieldEffectCore: the field effect with its user in its
 * value, or for a second user while another stands, that user alone; then the handler's line. */
function imprison(scene: EffectScene, event: EventOf<'effectStart'>, monId: number) {
  const { effect, base, perMon } = scene.numbers.effects.moveConditions.imprison
  const joins = sealers(scene.events, scene.at).some(
    (one) => !sameRef(one, event.who) && scene.state.inPlace(one) !== undefined,
  )
  const command = joins
    ? { command: 'SC_OP_ADD_FIELD_EFFECT_DEPEND_MON', args: [effect, monId] }
    : { command: 'SC_OP_ADD_FIELD_EFFECT', args: [effect, base + perMon * monId] }
  return [command, message(scene, LINES.sealed, [monId])]
}

/** HandlerDisable through BattleHandler_AddCondition: SC_OP_SET_CONDITION with the move it holds, a
 * turn more for a target that acted, then GetConditionAddMessage's line. Cursed Body's handler reads
 * the attacker's turn inside the attacker's own action, before the server marks it as taken, and
 * adds the condition inside its holder's pop-up. */
function disabled(scene: EffectScene, event: EventOf<'effectStart'>, monId: number) {
  const { cause, detail, source, who } = event
  const holder = cause && source && scene.state.inPlace(source)
  if (detail === undefined || (cause !== undefined && holder === undefined)) return undefined
  const { base, acted, perMove } = scene.numbers.effects.moveConditions.disable
  const later = holder === undefined && movesOf(scene, who).acted
  const move = gen5Move(detail)
  const value = base + (later ? acted : 0) + perMove * move
  const commands = [
    conditionOp(scene, monId, 'CONDITION_DISABLE', value),
    message(scene, LINES.disabled, [monId, move]),
  ]
  return holder === undefined ? commands : inPopup(holder.monId, commands)
}

/** Torment's condition for good, or Heal Block's at the turns of its move's data, then
 * GetConditionAddMessage's line. */
function added(scene: EffectScene, monId: number, id: string): ServerCommand[] | undefined {
  const { torment, healBlock } = scene.numbers.effects.moveConditions
  if (id === 'torment') {
    return [
      conditionOp(scene, monId, 'CONDITION_TORMENT', torment),
      message(scene, LINES.tormented, [monId]),
    ]
  }
  if (id !== 'healblock') return undefined
  return [
    conditionOp(scene, monId, 'CONDITION_HEAL_BLOCK', healBlock),
    message(scene, LINES.healBlocked, [monId]),
  ]
}

/** The start of one of the four. Only Disable comes from an ability (Cursed Body). */
function barStart(scene: EffectScene, event: EventOf<'effectStart'>) {
  const id = effectId('move', event.effect.name)
  const monId = scene.state.inPlace(event.who)?.monId
  if (id === undefined || monId === undefined) return undefined
  if (id === 'disable') return disabled(scene, event, monId)
  if (event.cause !== undefined) return undefined
  return id === 'imprison' ? imprison(scene, event, monId) : added(scene, monId, id)
}

/** An end that the log writes, by @pkmn's Gen 5 move ID: Condition_SetCureMessage's line, the
 * condition, and whether the client counts it down. */
interface BarEnd {
  readonly line: Gen5Line
  readonly condition: Counted | 'CONDITION_TORMENT'
}

const ENDS = new Map<string | undefined, BarEnd>([
  ['torment', { line: LINES.tormentEnded, condition: 'CONDITION_TORMENT' }],
  ['disable', { line: LINES.disableEnded, condition: 'CONDITION_DISABLE' }],
  ['healblock', { line: LINES.healBlockEnded, condition: 'CONDITION_HEAL_BLOCK' }],
])

/** The herb that ends Torment and Disable, by @pkmn's Gen 5 item ID. */
const MENTAL_HERB = 'mentalherb'

/** Whether `end` is the end of a condition that a Mental Herb cures here, of the Pokémon whose herb
 * `item` is. */
function isHerbCure(item: ScriptEvent | undefined, end: ScriptEvent | undefined): boolean {
  if (item?.kind !== 'itemEnd' || end?.kind !== 'effectEnd') return false
  if (effectId('item', item.item) !== MENTAL_HERB || item.cause !== undefined) return false
  const id = effectId('move', end.effect.name)
  return (id === 'torment' || id === 'disable') && sameRef(item.who, end.who)
}

/** The cure's command before an end's line: Torment has no count, so the client's condition goes
 * by the cure alone (turn-check.ts holds the counted ones). */
function cured(scene: EffectScene, monId: number, { condition }: BarEnd): ServerCommand[] {
  if (condition !== 'CONDITION_TORMENT') return cureBeforeEnd(scene, monId, condition)
  const held = conditionOp(scene, monId, condition, 0).args.slice(0, 2)
  return [{ command: 'SC_OP_CURE_MOVE_CONDITION', args: held }]
}

/** The end of Torment, Disable or Heal Block (ConditionCured, or HandlerMentalHerbUse through
 * BattleHandler_CureCondition): the cure where the turn's check does not clear the count, the line,
 * and the herb used up. */
function barEnd(scene: EffectScene, event: EventOf<'effectEnd'>) {
  const end = ENDS.get(effectId('move', event.effect.name))
  const monId = scene.state.inPlace(event.who)?.monId
  if (end === undefined || monId === undefined) return undefined
  if (event.silent === true) return []
  const item = scene.events[scene.at - 1]
  const herb = item?.kind === 'itemEnd' && isHerbCure(item, event) ? item.item : undefined
  return [
    ...cured(scene, monId, end),
    message(scene, end.line, [monId]),
    ...(herb === undefined ? [] : itemGone(scene, monId, gen5Item(herb))),
  ]
}

/** ServerControl_UseHeldItem for the Mental Herb whose cure the next line is. */
function herbUsed(scene: EffectScene, event: EventOf<'itemEnd'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined || !isHerbCure(event, scene.events[scene.at + 1])) return undefined
  return [{ command: 'SC_USE_HELD_ITEM', args: [who.monId] }]
}

/** The line of a move that a bar stops, by @pkmn's Gen 5 move ID of the reason
 * (ServerDisplay_MoveFailMessage's cases). */
const STOPS = new Map<string | undefined, Gen5Line>([
  ['disable', LINES.disableStops],
  ['healblock', LINES.healBlockStops],
  ['imprison', LINES.sealedStops],
  ['gravity', LINES.gravityStops],
])

/** A move barred as its turn comes: the line with the Pokémon and the move. */
function barred(scene: EffectScene, { who, reason, move }: EventOf<'cant'>) {
  const line = STOPS.get(effectId('move', reason.name))
  const monId = scene.state.inPlace(who)?.monId
  if (line === undefined || monId === undefined || move === undefined) return undefined
  return [message(scene, line, [monId, gen5Move(move)])]
}

/** The bars' sequences by the kind of event they write. */
export const BAR_SEQUENCES = {
  effectStart: barStart,
  effectEnd: barEnd,
  itemEnd: herbUsed,
  cant: barred,
} as const satisfies Sequences
