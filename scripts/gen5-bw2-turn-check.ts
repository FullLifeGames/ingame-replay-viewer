// What SC_OP_CONDITION_TURN_CHECK carries and counts (#202), from pokebw2 at its pin. The server's
// ServerControl_TurnCheckConditions walks every condition over the Pokémon in place and then puts
// the command once for all of them: how many Pokémon, how many conditions it walked, the zero after
// the last one among them, and the Pokémon's mon IDs packed into one word, each free slot at the
// value the array starts with. The client counts each condition up by one
// (BattleMon_TickCondition, which leaves sleep and confusion out) and clears it at the turns its
// value holds in BattleCondition's `common`. The errors name the function and the shape the reader
// expected, never a number of pokebw2.
import type { TurnCheckNumbers } from '../src/gen5/bw2-flow-numbers.ts'
import { literal } from './gen5-bw2-c.ts'
import { conditionBits } from './gen5-bw2-effects.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { bodyText, literalOf } from './gen5-bw2-flow.ts'

/** The files the reader parses beside those the generator reads already, by role. */
export const TURN_CHECK_SOURCES = {
  tablesC: 'src/battle/btl_tables.c',
  pokeparamC: 'src/battle/btl_pokeparam.c',
}

/** The texts of TURN_CHECK_SOURCES by role, with the server's flow (`flowC`), btl_calc.c (`calcC`)
 * and the condition header (`pokeparamH`) under the generator's roles. */
export type TurnCheckInput = Record<
  keyof typeof TURN_CHECK_SOURCES | 'flowC' | 'calcC' | 'pokeparamH',
  string
>

const CHECK = 'ServerControl_TurnCheckConditions'
const PACK = 'BtlCalc_PackMonIDs'
const TABLE = 'GetConditionByIndex'
const TICK = 'BattleMon_TickCondition'

/** The walk's start: a count from 0 that steps past the zero after the last condition. */
const WALK = `index = 0; while (TRUE) { u32 condition = ${TABLE}(index++); if (condition == 0) { break; }`
/** The one command, right after the walk's loop. */
const PUT = `} BtlServerCmdQueue_Put(flow->queue, SC_OP_CONDITION_TURN_CHECK, (u8)count, (u8)index, ${PACK}(monIds)); return`

/** The values the server's array of mon IDs starts with, one for each slot; throws where the check
 * walks or puts its command another way. */
function emptySlots(flowC: string): number[] {
  const body = bodyText(flowC, CHECK)
  if (!body.includes(WALK)) throw bw2Error(`${CHECK}: no walk over every condition to the zero`)
  const puts = body.split('SC_OP_CONDITION_TURN_CHECK').length - 1
  if (puts !== 1 || !body.includes(PUT)) throw bw2Error(`${CHECK}: no one command after its loop`)
  const [, size = '', values = ''] = /\bu8 monIds\[(\w+)\] = \{([^}]*)\};/.exec(body) ?? []
  const empty = values
    .split(',')
    .filter((value) => value.trim() !== '')
    .map((value) => literalOf(value.trim(), CHECK, 'start of a slot'))
  if (empty.length === 0 || empty.length !== literal(size)) {
    throw bw2Error(`${CHECK}: no start for each slot of its mon IDs`)
  }
  return empty
}

/** The bits a mon ID takes in the packed word of `slots` slots, the first one lowest. */
function monIdBits(calcC: string, slots: number): number {
  const shape =
    /for \(i = 0; i < (\w+); i\+\+\) \{ packed \|= \(values\[i\] & (\w+)\) << \(i \* (\w+)\); \}/
  const [, count = '', mask = '', bits = ''] = shape.exec(bodyText(calcC, PACK)) ?? []
  const width = literalOf(bits, PACK, 'bits of a mon ID')
  if (literal(count) !== slots || literal(mask) !== 2 ** width - 1) {
    throw bw2Error(`${PACK}: its slots or its mask part from the mon IDs it takes`)
  }
  return width
}

/** The count of conditions GetConditionByIndex gives before its zero, which its table holds. */
function conditionCount(tablesC: string): number {
  const shape = /^if \(index < (\w+)\) \{ return (\w+)\[index\]; \} return 0;$/
  const [, bound = '', table = ''] = shape.exec(bodyText(tablesC, TABLE)) ?? []
  const count = literalOf(bound, TABLE, 'count of conditions')
  const rows = new RegExp(`\\b${table}\\[\\] = \\{([^}]*)\\}`).exec(tablesC)?.[1] ?? ''
  if (rows.split(',').filter((row) => row.trim() !== '').length !== count) {
    throw bw2Error(`${TABLE}: its table holds another count of conditions`)
  }
  return count
}

/** Throws unless the client's tick leaves sleep and confusion out, counts a condition with turns up
 * by one and clears it at its turns. */
function checkTick(pokeparamC: string): void {
  const body = bodyText(pokeparamC, TICK)
  const out = 'if (index == CONDITION_SLEEP || index == CONDITION_CONFUSION) { return FALSE; }'
  if (!body.includes(out)) throw bw2Error(`${TICK}: sleep and confusion do not stay out`)
  const counter = 'mon->core.conditionCounters[index]'
  const steps = `if (turns != 0) { ${counter}++; if (${counter} >= turns) {`
  if (!body.includes(steps)) throw bw2Error(`${TICK}: no count up to a condition's turns`)
}

/** What the condition turn check carries, and where a condition's value holds its turns. */
export function turnCheck(input: TurnCheckInput): TurnCheckNumbers {
  checkTick(input.pokeparamC)
  const emptyMonIds = emptySlots(input.flowC)
  const { bit, bits } = conditionBits(input.pokeparamH, 'common', 'turns')
  return {
    // The server's count steps past the zero that ends its walk.
    walked: conditionCount(input.tablesC) + 1,
    emptyMonIds,
    monIdBits: monIdBits(input.calcC, emptyMonIds.length),
    turns: { step: 2 ** bit, values: 2 ** bits },
  }
}
