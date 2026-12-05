// The player's answer to a menu of the battle (#175), from pokebw2 at its pin: the client answers
// with a BattleAction (include/battle/btl_action.h), a union whose `action` gives its kind. The
// reader lays out the union's structs of a move and of a switch by name and names the kinds, and
// measures how far the client's cmdLimitTime lies before its actions, where an answer points. Part
// of build/gen5/bw2.json; the errors name places and show no number of pokebw2.
import type { ActionNumbers, LimitNumbers } from '../src/gen5/bw2-action-numbers.ts'
import type { StructLayout } from '../src/gen5/bw2-numbers.ts'
import { closingBrace, enumAround, stripComments } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { memberLayout } from './gen5-bw2-struct.ts'

/** The files of the action and of the client, by role; the client's random context comes from
 * the direct entry's `mathH`. */
export const ACTION_SOURCES = {
  actionH: 'include/battle/btl_action.h',
  clientC: 'src/battle/btl_client.c',
}

/** What the reader reads. */
export interface ActionInput {
  actionH: string
  clientC: string
  mathH: string
}

const UNION = 'union BattleAction {'
const FIGHT = 'BATTLE_ACTION_FIGHT'
/** The kinds that a menu's pick can be. */
const KINDS = [FIGHT, 'BATTLE_ACTION_CHANGE']

/** The members the page reads of each struct. */
const MEMBERS = { bits: ['action', 'target', 'move'], change: ['action', 'pos', 'slot', 'deplete'] }

/** The layouts of the union's structs by name. */
function unionStructs(source: string): Map<string, StructLayout> {
  const code = stripComments(source)
  const at = code.indexOf(UNION)
  if (at < 0) throw bw2Error('the action has no union BattleAction')
  const body = code.slice(at, closingBrace(code, at + UNION.length - 1))
  const structs = body.matchAll(/\bstruct\s*\{([^}]*)\}\s*(\w+)\s*;/g)
  return new Map(
    [...structs].map(([, members = '', name = '']) => [name, memberLayout(code, members)]),
  )
}

/** The struct `name` of the union with every member the page reads. */
function structOf(structs: Map<string, StructLayout>, name: keyof typeof MEMBERS): StructLayout {
  const layout = structs.get(name)
  if (layout === undefined) throw bw2Error(`BattleAction has no struct ${name}`)
  const missing = MEMBERS[name].filter((member) => layout.fields[member] === undefined)
  if (missing.length > 0) throw bw2Error(`BattleAction.${name} lacks ${missing.join(', ')}`)
  return layout
}

const place = ({ fields }: StructLayout) => JSON.stringify(fields.action)

const CLIENT = 'struct BtlClient {'
/** The member whose pointer an answer leaves. A pointer sits at a word, and no member of the
 * game's compiler at more, so the members from it on lay out as they do in the whole struct. */
const ANSWER = 'returnData'
/** A scalar of each alignment, which stands in for the union of the client's actions. */
const SCALARS: Readonly<Record<number, string>> = { 1: 'u8', 2: 'u16', 4: 'u32' }

/** The client's members as written, white space as single blanks. */
function clientMembers(clientC: string): string[] {
  const code = stripComments(clientC)
  const at = code.indexOf(CLIENT)
  if (at < 0) throw bw2Error('the client has no struct BtlClient')
  const body = code.slice(at + CLIENT.length, closingBrace(code, at + CLIENT.length - 1) - 1)
  return body
    .split(';')
    .map((member) => member.trim().replace(/\s+/g, ' '))
    .filter((member) => member !== '')
}

/** How far the client's cmdLimitTime lies before its actions, and its width. */
function limitNumbers({ clientC, mathH }: ActionInput, action: StructLayout): LimitNumbers {
  const members = clientMembers(clientC)
  const indexOf = (name: string) => {
    const at = members.findIndex((member) => new RegExp(`\\b${name}\\s*(\\[|$)`).test(member))
    if (at < 0) throw bw2Error(`BtlClient has no member ${name}`)
    return at
  }
  const [from, limit, to] = [indexOf(ANSWER), indexOf('cmdLimitTime'), indexOf('actions')]
  if (!(from < limit && limit < to))
    throw bw2Error('BtlClient keeps cmdLimitTime outside its answer')
  const scalar = SCALARS[action.align]
  if (scalar === undefined) throw bw2Error("BattleAction's alignment is no scalar's")
  const slice = [...members.slice(from, to), `${scalar} actions`].join(';\n')
  const { fields } = memberLayout(`${clientC}\n${mathH}`, slice)
  const { cmdLimitTime, actions } = fields
  if (cmdLimitTime === undefined || actions === undefined) {
    throw bw2Error('BtlClient lays out no cmdLimitTime')
  }
  return { before: actions.offset - cmdLimitTime.offset, size: cmdLimitTime.size }
}

/** An action's layouts, kinds and the client's cmdLimitTime; throws by name on a struct, member or
 * kind it lacks. */
export function actionNumbers(input: ActionInput): ActionNumbers {
  const { actionH } = input
  const structs = unionStructs(actionH)
  const layouts = { bits: structOf(structs, 'bits'), change: structOf(structs, 'change') }
  if (new Set([...structs.values()].map(({ size }) => size)).size !== 1) {
    throw bw2Error("BattleAction's structs differ in size")
  }
  if (place(layouts.bits) !== place(layouts.change)) {
    throw bw2Error('BattleAction keeps action at two places')
  }
  const kinds = enumAround(actionH, FIGHT)
  const missing = KINDS.filter((kind) => kinds[kind] === undefined)
  if (missing.length > 0) throw bw2Error(`an action's kinds lack ${missing.join(', ')}`)
  return { layouts, kinds, cmdLimitTime: limitNumbers(input, layouts.bits) }
}
