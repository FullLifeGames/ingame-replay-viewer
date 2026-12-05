// The player's answer to a menu of the battle (#175), from pokebw2 at its pin: the client answers
// with a BattleAction (include/battle/btl_action.h), a union whose `action` gives its kind. The
// reader lays out the union's structs of a move and of a switch by name and names the kinds. Part
// of build/gen5/bw2.json; the errors name places and show no number of pokebw2.
import type { ActionNumbers } from '../src/gen5/bw2-action-numbers.ts'
import type { StructLayout } from '../src/gen5/bw2-numbers.ts'
import { closingBrace, enumAround, stripComments } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { memberLayout } from './gen5-bw2-struct.ts'

/** The file of the action, by role. */
export const ACTION_SOURCES = { actionH: 'include/battle/btl_action.h' }

const UNION = 'union BattleAction {'
const FIGHT = 'BATTLE_ACTION_FIGHT'
/** The kinds that a menu's pick can be. */
const KINDS = [FIGHT, 'BATTLE_ACTION_CHANGE']

/** The members the page reads of each struct. */
const MEMBERS = { bits: ['action', 'target', 'move'], change: ['action', 'pos', 'slot'] }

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

/** An action's layouts and kinds; throws by name on a struct, member or kind it lacks. */
export function actionNumbers(actionH: string): ActionNumbers {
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
  return { layouts, kinds }
}
