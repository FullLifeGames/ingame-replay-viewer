// The values SC_OP_SET_CONDITION carries for the conditions that moves add (#162), from pokebw2 at
// its pin: Perish Song's from its move data, which BtlCalc_MakeMoveCondition turns into a condition
// of turns (at the most turns, as sleep's and confusion's in gen5-bw2-effects.ts), and Mean Look's,
// which HandlerSpiderWeb builds with BtlCalc_MakePokeCondition from the trapper's mon ID: the
// type's value plus the mon ID in the turns of `common`. Leech Seed's, Wrap's, Encore's and Taunt's
// come from their makers in battle_condition.c and btl_calc.c, each field at its place in
// BattleCondition's union, and the effects of Leech Seed's and a binding move's damage from
// condition_effects.c. The conditions of the moves that Black 2's menu bars (#226) come from their
// handlers, Disable's from Cursed Body's too, and Heal Block's from its move data. The Choice
// lock's comes from the two handlers of the Choice items (#241). The errors name
// the function or the data and the shape the reader expected, never a number of pokebw2.
import type { MoveConditionNumbers } from '../src/gen5/bw2-flow-numbers.ts'
import { defineValue, literal } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { caseLiteral, conditionField, conditionOf, conditionType } from './gen5-bw2-effects.ts'
import { effectOf } from './gen5-bw2-field-effects.ts'
import { bodyText, literalOf } from './gen5-bw2-flow.ts'

/** The files the reader parses beside those the generator reads already, by role. */
export const MOVE_CONDITION_SOURCES = {
  perishSongData: 'res/moves/perish_song/data.json',
  wrapData: 'res/moves/wrap/data.json',
  healBlockData: 'res/moves/heal_block/data.json',
  conditionC: 'src/battle/battle_condition.c',
}

/** The texts of MOVE_CONDITION_SOURCES by role, with the condition header (`pokeparamH`),
 * btl_calc.c (`calcC`), the move handlers (`movesC`), the ability handlers (`abilitiesC`), the
 * item handlers (`itemsC`), the
 * conditions' effects (`conditionsC`), the positions' header (`posH`) and the battle's constants
 * (`battleH`) under the generator's roles. */
export type MoveConditionInput = Record<
  | keyof typeof MOVE_CONDITION_SOURCES
  | 'pokeparamH'
  | 'calcC'
  | 'movesC'
  | 'abilitiesC'
  | 'itemsC'
  | 'conditionsC'
  | 'posH'
  | 'battleH',
  string
>

/** What a move's data says of the condition it inflicts. */
interface Inflicts {
  readonly condition?: unknown
  readonly duration?: unknown
  readonly max_turns?: unknown
}

/** What a move's data must inflict: the move, the condition, its type and what that type is. */
interface Inflicted {
  readonly move: string
  readonly condition: string
  readonly type: number
  readonly lasts: string
}

/** The most turns of the condition a move's data inflicts; throws where it inflicts another one
 * or one of another type. */
function inflicted(data: string, { move, condition, type, lasts }: Inflicted): number {
  const { inflicts } = JSON.parse(data) as { inflicts?: Inflicts }
  if (inflicts?.condition !== condition) throw bw2Error(`${move}'s data: no ${condition}`)
  const turns = inflicts.max_turns
  if (inflicts.duration !== type || typeof turns !== 'number') {
    throw bw2Error(`${move}'s data: its condition lasts no ${lasts}`)
  }
  return turns
}

/** A condition of turns at the most turns that a move's data inflicts. */
function turnsFromData(
  input: MoveConditionInput,
  data: string,
  { move, condition }: Pick<Inflicted, 'move' | 'condition'>,
): number {
  const type = conditionType(input.pokeparamH)('TURNS')
  const lasts = 'number of turns'
  const turns = inflicted(data, { move, condition, type, lasts })
  return conditionOf(input.pokeparamH)(type, turns, `${move}'s turns`)
}

const MAKER = 'BtlCalc_MakePokeCondition'

/** Mean Look's value as base + perMon × the trapper's mon ID: HandlerSpiderWeb's value comes from
 * BtlCalc_MakePokeCondition, which sets the type and puts the mon ID in the turns of `common`. */
function trapper(input: MoveConditionInput): MoveConditionNumbers['trapper'] {
  if (!bodyText(input.movesC, 'HandlerSpiderWeb').includes(`value = ${MAKER}(monId);`)) {
    throw bw2Error(`HandlerSpiderWeb: no value ${MAKER}(monId)`)
  }
  const body = bodyText(input.calcC, MAKER)
  const type = /\bcondition\.common\.type = BTL_CONDITION_TYPE_(\w+);/.exec(body)?.[1]
  if (type === undefined || !body.includes('condition.common.turns = monId;')) {
    throw bw2Error(`${MAKER}: no type and mon ID in common`)
  }
  const value = conditionType(input.pokeparamH)(type)
  const condition = conditionOf(input.pokeparamH)
  const base = condition(value, 0, "Mean Look's trapper")
  return { base, perMon: condition(value, 1, "Mean Look's trapper") - base }
}

/** `fn`'s body in `source`; throws by `fn` and `shape` unless it holds every one of `parts`. */
function holding(source: string, fn: string, parts: readonly string[], shape: string): string {
  const body = bodyText(source, fn)
  if (!parts.every((part) => body.includes(part))) throw bw2Error(`${fn}: no ${shape}`)
  return body
}

/** The type a maker of battle_condition.c sets, checked to fill `fields` from its arguments. */
function makerType(input: MoveConditionInput, maker: string, fields: readonly string[]): number {
  const parts = fields.map((field) => `condition.${field};`)
  const body = holding(input.conditionC, maker, parts, 'fields from its arguments')
  const type = /\bcondition\.common\.type = BTL_CONDITION_TYPE_(\w+);/.exec(body)?.[1]
  if (type === undefined) throw bw2Error(`${maker}: no condition type`)
  return conditionType(input.pokeparamH)(type)
}

/** Leech Seed's value by the seeder's position, which HandlerLeechSeed puts in the param of
 * MakeConditionParamPermanent. */
function seeder(input: MoveConditionInput): MoveConditionNumbers['seeder'] {
  const maker = 'MakeConditionParamPermanent'
  const call = `${maker}(BtlServerFlow_GetMonBattlePos(flow, monId))`
  holding(input.movesC, 'HandlerLeechSeed', [call], 'position in its value')
  const type = makerType(input, maker, ['timed.param = param'])
  return {
    base: conditionField(input.pokeparamH, 'common', 'type')(type, "Leech Seed's type"),
    perPos: conditionField(input.pokeparamH, 'timed', 'param')(1, 'a position'),
  }
}

const BIND_PARAM =
  /if \(condition->common\.type == BTL_CONDITION_TYPE_DEPEND_MON_TURNS\) \{ condition->raw = \(condition->raw & [^)]+\) \| \(\(\(u32\)value << ([^)]+)\) >> ([^)]+)\); return; \}/

/** The step of the move in a binder's condition: Condition_SetParam shifts it into the raw value
 * for the type that names a mon and turns. */
function bindParamStep(conditionC: string): number {
  const fn = 'Condition_SetParam'
  const shape = BIND_PARAM.exec(bodyText(conditionC, fn))
  if (shape === null) {
    throw bw2Error(`${fn}: no shifted param for BTL_CONDITION_TYPE_DEPEND_MON_TURNS`)
  }
  const up = literalOf(shape[1] ?? '', fn, 'shift up')
  return 2 ** (up - literalOf(shape[2] ?? '', fn, 'shift down'))
}

/** Wrap's value at its most turns by the binder's mon ID and the move: the move's data asks
 * BtlCalc_MakeMoveCondition for MakeConditionDependPokeTurns, and HandlerBind sets the move. */
function binder(input: MoveConditionInput): MoveConditionNumbers['binder'] {
  const maker = 'MakeConditionDependPokeTurns'
  const drawn = 'u8 turns = BtlCalc_RandomRange(param.min, param.max);'
  holding(input.calcC, 'BtlCalc_MakeMoveCondition', [drawn, `${maker}(monId, turns)`], 'binder')
  const setParam = [
    'move = BattleEventItem_GetSubID(item);',
    'Condition_SetParam(&condition, move);',
  ]
  holding(input.movesC, 'HandlerBind', setParam, 'move in its value')
  const type = makerType(input, maker, ['common.turns = turns', 'mon.monId = monId'])
  const turns = inflicted(input.wrapData, {
    move: 'Wrap',
    condition: 'CONDITION_BIND',
    type,
    lasts: 'turns that name its binder',
  })
  return {
    base: conditionOf(input.pokeparamH)(type, turns, "Wrap's turns"),
    perMon: conditionField(input.pokeparamH, 'mon', 'monId')(1, 'a mon ID'),
    perMove: bindParamStep(input.conditionC),
  }
}

/** A handler's own turns (`u8 turns = <literal>;`), checked to add a turn for a target whose turn
 * flag says it used its move this turn and to pass them to `made`. */
function handlerTurns(input: MoveConditionInput, fn: string, made: string): number {
  const body = holding(input.movesC, fn, [`param->value = ${made};`], `value ${made}`)
  if (!/if \(GetTurnFlag\(target, \w+\)\) \{ turns\+\+; \}/.test(body)) {
    throw bw2Error(`${fn}: no turn more for a target that acted`)
  }
  return literalOf(/\bu8 turns = ([^;]+);/.exec(body)?.[1] ?? '', fn, 'turns')
}

/** Encore's value by the move it holds (AddTurnCondition) and Taunt's (BtlCalc_MakeTurnCondition),
 * at their handlers' turns. */
function encoreAndTaunt(input: MoveConditionInput) {
  const { pokeparamH } = input
  const condition = conditionOf(pokeparamH)
  const encore = handlerTurns(input, 'HandlerEncore', 'AddTurnCondition(turns, move)')
  const encoreType = makerType(input, 'AddTurnCondition', [
    'common.turns = turns',
    'timed.param = param',
  ])
  const taunt = handlerTurns(input, 'HandlerTaunt', 'BtlCalc_MakeTurnCondition(turns)')
  const turnsType = 'condition.common.type = BTL_CONDITION_TYPE_TURNS;'
  holding(
    input.calcC,
    'BtlCalc_MakeTurnCondition',
    [turnsType, 'condition.common.turns = turns;'],
    'turns',
  )
  const acted = conditionField(pokeparamH, 'common', 'turns')(1, 'a turn')
  const perMove = conditionField(pokeparamH, 'timed', 'param')(1, 'a move')
  const tauntType = conditionType(pokeparamH)('TURNS')
  return {
    encore: { base: condition(encoreType, encore, "Encore's turns"), acted, perMove },
    taunt: { base: condition(tauntType, taunt, "Taunt's turns"), acted },
  }
}

/** Leech Seed's effect: ConditionEndTurnLeechSeed sets up its line's message, then steps it on to
 * the effect, which goes out between the seeder's position and the seeded Pokémon's. */
function leechSeedEffect(conditionsC: string): number {
  const fn = 'ConditionEndTurnLeechSeed'
  const between = [
    'damage->effect = message;',
    'damage->effectArg1 = pos;',
    'damage->effectArg2 = BtlServerFlow_MonIDToPos(flow, monId);',
  ]
  const body = holding(conditionsC, fn, between, 'effect between the two positions')
  const start = /\bmessage = ([^;]+);/.exec(body)?.[1] ?? ''
  const step = /\bmessage \+= ([^;]+);/.exec(body)?.[1] ?? ''
  return literalOf(start, fn, 'message') + literalOf(step, fn, 'step to its effect')
}

/** The effect of each binding move's damage, by the move's constant; each goes out at the held
 * Pokémon alone (its second position is BTL_POS_NONE). */
function bindEffects(input: MoveConditionInput): Record<string, number> {
  const fn = 'ConditionEndTurnBind'
  const body = bodyText(input.conditionsC, fn)
  const second = /\bdamage->effectArg2 = ([^;]+);/.exec(body)?.[1] ?? ''
  if (literal(second) !== defineValue(input.posH, 'BTL_POS_NONE')) {
    throw bw2Error(`${fn}: its effect goes out at more than the held Pokémon`)
  }
  const moves = [...body.matchAll(/\bcase (MOVE_\w+):/g)].map(([, move = '']) => move)
  return Object.fromEntries(moves.map((move) => [move, caseLiteral(input.conditionsC, fn, move)]))
}

/** A handler that disables its target: the turns it sets, checked to add a turn for one whose turn
 * flag says it used its move this turn and to hold the move in an AddTurnCondition. */
function disableTurns(source: string, fn: string): number {
  const made = 'AddTurnCondition(turns, move)'
  const body = holding(source, fn, [`param->value = ${made};`], `value ${made}`)
  if (!/if \(GetTurnFlag\(\w+, \w+\)\) \{ turns\+\+; \}/.test(body)) {
    throw bw2Error(`${fn}: no turn more for a target that acted`)
  }
  return literalOf(/\bturns = ([^;]+);/.exec(body)?.[1] ?? '', fn, 'turns')
}

/** Disable's value by the move it holds, at HandlerDisable's turns; HandlerCursedBody's are the
 * same. */
function disable(input: MoveConditionInput): MoveConditionNumbers['disable'] {
  const turns = disableTurns(input.movesC, 'HandlerDisable')
  if (disableTurns(input.abilitiesC, 'HandlerCursedBody') !== turns) {
    throw bw2Error("HandlerCursedBody: not HandlerDisable's turns")
  }
  const { pokeparamH } = input
  const type = makerType(input, 'AddTurnCondition', ['common.turns = turns', 'timed.param = param'])
  return {
    base: conditionOf(pokeparamH)(type, turns, "Disable's turns"),
    acted: conditionField(pokeparamH, 'common', 'turns')(1, 'a turn'),
    perMove: conditionField(pokeparamH, 'timed', 'param')(1, 'a move'),
  }
}

/** Torment's value for good, which HandlerTorment takes from MakeConditionPermanent. */
function torment(input: MoveConditionInput): number {
  const maker = 'MakeConditionPermanent'
  holding(input.movesC, 'HandlerTorment', [`param->value = ${maker}();`], `value ${maker}()`)
  return conditionOf(input.pokeparamH)(makerType(input, maker, []), 0, "Torment's turns")
}

/** Imprison's field effect and its value by its user's mon ID: HandlerImprison takes it from
 * MakeConditionDependPoke, which puts the mon ID in the turns of `common`. */
function imprison(input: MoveConditionInput): MoveConditionNumbers['imprison'] {
  const maker = 'MakeConditionDependPoke'
  const handler = 'HandlerImprison'
  holding(input.movesC, handler, [`param->value = ${maker}(monId);`], `value ${maker}(monId)`)
  const type = makerType(input, maker, ['common.turns = monId'])
  const condition = conditionOf(input.pokeparamH)
  const base = condition(type, 0, "Imprison's user")
  return {
    effect: effectOf(input.movesC, handler, 'FIELD_CONDITION_IMPRISON', input.battleH),
    base,
    perMon: condition(type, 1, "Imprison's user") - base,
  }
}

/** The Choice lock's value by the move it locks into: HandlerChoiceItemCommonMoveLock sets
 * CONDITION_CHOICE_LOCK with the move as the param of MakeConditionParamPermanent, and
 * HandlerChoiceItemCommonItemChange cures the same condition. */
function choiceLock(input: MoveConditionInput): MoveConditionNumbers['choiceLock'] {
  const maker = 'MakeConditionParamPermanent'
  const lock = 'param->condition = CONDITION_CHOICE_LOCK;'
  holding(
    input.itemsC,
    'HandlerChoiceItemCommonMoveLock',
    [lock, `param->value = ${maker}(move);`],
    `CONDITION_CHOICE_LOCK with ${maker}(move)`,
  )
  holding(
    input.itemsC,
    'HandlerChoiceItemCommonItemChange',
    ['BTL_HANDLER_CURE_CONDITION', lock],
    'cure of CONDITION_CHOICE_LOCK',
  )
  const type = makerType(input, maker, ['timed.param = param'])
  return {
    base: conditionOf(input.pokeparamH)(type, 0, "the Choice lock's turns"),
    perMove: conditionField(input.pokeparamH, 'timed', 'param')(1, 'a move'),
  }
}

/** The conditions of the moves that Black 2's menu bars (#226). */
const barConditions = (input: MoveConditionInput) => ({
  torment: torment(input),
  disable: disable(input),
  healBlock: turnsFromData(input, input.healBlockData, {
    move: 'Heal Block',
    condition: 'CONDITION_HEAL_BLOCK',
  }),
  imprison: imprison(input),
})

/** The values of the conditions that moves add, and the effects of their damage. */
export const moveConditions = (input: MoveConditionInput): MoveConditionNumbers => ({
  perishSong: turnsFromData(input, input.perishSongData, {
    move: 'Perish Song',
    condition: 'CONDITION_PERISH_SONG',
  }),
  trapper: trapper(input),
  seeder: seeder(input),
  binder: binder(input),
  ...encoreAndTaunt(input),
  ...barConditions(input),
  choiceLock: choiceLock(input),
  leechSeedEffect: leechSeedEffect(input.conditionsC),
  bindEffects: bindEffects(input),
})
