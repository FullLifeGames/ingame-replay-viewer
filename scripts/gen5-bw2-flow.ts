// The numbers the server's flow puts as literals (#107, #108), from pokebw2 at its pin: the damage
// kinds of the hit flash, which ServerDisplay_Damage picks in an if chain and sends with
// SC_DAMAGE_PLURAL; the heal effect ServerControl_RecoverHPCore shows with SC_EFFECT_BY_POS; the
// recall effects ServerControl_SwitchOut and ServerControl_ForceSwitch pass on for SC_RECALL;
// the flag ServerControl_FaintPokemon passes on for SC_FAINT_HP_GAUGE; and the index
// ServerControl_CheckChargeTurn sets for a charged move's release (#110). pokebw2 has no name for
// any of them (BtlvCore_PlayDamageSE says the set has none yet), so the reader takes each from its
// function by shape, a passed one at the callee's parameter of its name, and throws on any other.
// The errors name the function, the role and the shape the reader expected, never the C they met,
// so they show no number of pokebw2. The C files that put the backend's lines are roles here too,
// for the cross-check in gen5-bw2-lines.ts.
import type { FlowNumbers, SwitchNumbers } from '../src/gen5/bw2-flow-numbers.ts'
import { bodyOf, literal, stripComments } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'

/** The server's flow and the handlers of items, moves, abilities, side effects and conditions,
 * by role. */
export const FLOW_SOURCES = {
  flowC: 'src/battle/btl_server_flow.c',
  itemsC: 'src/battle/handler/item_handlers.c',
  movesC: 'src/battle/handler/move_handlers.c',
  abilitiesC: 'src/battle/handler/ability_handlers.c',
  sideC: 'src/battle/handler/side_handlers.c',
  conditionsC: 'src/battle/handler/condition_effects.c',
  posC: 'src/battle/handler/pos_handlers.c',
}

/** The texts of FLOW_SOURCES by role. */
export type FlowInput = Record<keyof typeof FLOW_SOURCES, string>

/** The body of the function `fn`, without comments and with its white space as single blanks. */
export const bodyText = (source: string, fn: string) =>
  stripComments(bodyOf(source, ` ${fn}(`))
    .replace(/\s+/g, ' ')
    .trim()

/** A literal of `fn`'s body, or a throw that names `fn` and the role alone. */
export function literalOf(text: string, fn: string, role: string): number {
  const value = literal(text)
  if (value === undefined) throw bw2Error(`${fn}: the ${role} is no number literal`)
  return value
}

const DAMAGE = 'ServerDisplay_Damage'
const KIND_CHAIN =
  /if \(superEffective\) \{ kind = ([^;]+); \} else if \(notVeryEffective\) \{ kind = ([^;]+); \} else \{ kind = ([^;]+); \}/

/** The kinds of the hit flash for a super effective, a resisted and any other hit. */
export function damageKinds(flowC: string): FlowNumbers['damageKinds'] {
  const body = bodyText(flowC, DAMAGE)
  const chain = KIND_CHAIN.exec(body)
  if (chain === null) {
    throw bw2Error(
      `${DAMAGE}: no chain if (superEffective) … else if (notVeryEffective) … else that sets kind`,
    )
  }
  const [, strong = '', weak = '', plain = ''] = chain
  if (body.match(/\bkind =/g)?.length !== 3) throw bw2Error(`${DAMAGE} sets kind outside its chain`)
  if (!/SC_DAMAGE_PLURAL,[^;]*\(u8\)kind\b/.test(body)) {
    throw bw2Error(`${DAMAGE} sends no SC_DAMAGE_PLURAL with the kind`)
  }
  return {
    super: literalOf(strong, DAMAGE, 'kind'),
    resisted: literalOf(weak, DAMAGE, 'kind'),
    plain: literalOf(plain, DAMAGE, 'kind'),
  }
}

const RECOVER = 'ServerControl_RecoverHPCore'

/** The effect a heal shows at the Pokémon's position. */
export function recoverEffect(flowC: string): number {
  const puts = [
    ...bodyText(flowC, RECOVER).matchAll(
      /BtlServerCmdQueue_Put\([^,]+, SC_EFFECT_BY_POS, [^,]+, ([^,)]+)\)/g,
    ),
  ]
  if (puts.length !== 1) {
    throw bw2Error(`${RECOVER} puts SC_EFFECT_BY_POS not exactly once`)
  }
  return literalOf(puts[0]?.[1]?.trim() ?? '', RECOVER, 'effect')
}

/** The index just past the parenthesis that closes the one at `open`, or the text's end. */
function closingParen(text: string, open: number): number {
  let depth = 0
  for (let at = open; at < text.length; at++) {
    if (text[at] === '(') depth++
    else if (text[at] === ')' && --depth === 0) return at + 1
  }
  return text.length
}

/** A list of C arguments or parameters split at its top-level commas, each trimmed. */
function splitList(list: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let at = 0; at < list.length; at++) {
    if (list[at] === '(') depth++
    else if (list[at] === ')') depth--
    else if (list[at] === ',' && depth === 0) {
      parts.push(list.slice(start, at).trim())
      start = at + 1
    }
  }
  return [...parts, list.slice(start).trim()]
}

/** Each place `fn` stands with its list in `text`: the list's parts, and the first character
 * after it (`{` for a definition). */
function listsOf(text: string, fn: string): { parts: string[]; next: string }[] {
  return [...text.matchAll(new RegExp(`(?<!\\w)${fn}\\(`, 'g'))].map(({ index }) => {
    const open = index + fn.length
    const close = closingParen(text, open)
    return {
      parts: splitList(text.slice(open + 1, close - 1)),
      next: text.slice(close).trim()[0] ?? '',
    }
  })
}

/** The names of the parameters of `fn`'s definition, in order. */
function paramsOf(source: string, fn: string): string[] {
  const definition = listsOf(stripComments(source), fn).find(({ next }) => next === '{')
  if (definition === undefined) throw bw2Error(`no definition of ${fn} in the source`)
  return definition.parts.map((part) => /(\w+)(\s*\[[^\]]*\])*$/.exec(part)?.[1] ?? '')
}

/** Where `fn`'s definition has the parameter `param`. */
function paramIndex(source: string, fn: string, param: string): number {
  const index = paramsOf(source, fn).indexOf(param)
  if (index < 0) throw bw2Error(`${fn} has no parameter ${param}`)
  return index
}

/** Each call of `callee` in `caller`'s body, its arguments by the names of the callee's
 * parameters, both functions defined in `source` (#109). */
export function callsOf(source: string, caller: string, callee: string): Record<string, string>[] {
  const params = paramsOf(source, callee)
  return listsOf(bodyText(source, caller), callee).map(({ parts }) =>
    Object.fromEntries(params.map((param, at) => [param, parts[at] ?? ''])),
  )
}

/** The literal `caller` passes to `callee` at the parameter `param`, which also names its role;
 * both functions are defined in `flowC`. */
export function passedLiteral(
  flowC: string,
  caller: string,
  callee: string,
  param: string,
): number {
  const calls = listsOf(bodyText(flowC, caller), callee)
  if (calls.length !== 1) throw bw2Error(`${caller} calls ${callee} not exactly once`)
  const index = paramIndex(flowC, callee, param)
  return literalOf(calls[0]?.parts[index] ?? '', caller, param)
}

/** The effects SC_RECALL shows as a Pokémon leaves: ServerControl_SwitchOut's for a switch, and
 * ServerControl_ForceSwitch's for a drag by Roar or Whirlwind. */
export const switchEffects = (flowC: string): FlowNumbers['switchEffects'] => ({
  switchOut: passedLiteral(
    flowC,
    'ServerControl_SwitchOut',
    'ServerControl_SwitchOutCore',
    'effect',
  ),
  drag: passedLiteral(
    flowC,
    'ServerControl_ForceSwitch',
    'ServerControl_ForceSwitchCore',
    'effect',
  ),
})

/** The flag of SC_FAINT_HP_GAUGE for a Pokémon that faints with HP left. */
export const faintGaugeFlag = (flowC: string): number =>
  passedLiteral(flowC, 'ServerControl_FaintPokemon', 'ServerDisplay_FaintPokemon', 'flag')

const CHARGE = 'ServerControl_CheckChargeTurn'

/** The index ServerControl_CheckChargeTurn sets as the move's effect before the release, which
 * ServerControl_PutMoveAnimation sends with SC_MOVE_ANIM as the charged move fires (#110). */
export function chargeRelease(flowC: string): number {
  const sets = [...bodyText(flowC, CHARGE).matchAll(/\bmoveEffect->index = ([^;]+);/g)]
  if (sets.length !== 1) {
    throw bw2Error(`${CHARGE} sets the release index (moveEffect->index = …;) not exactly once`)
  }
  return literalOf(sets[0]?.[1] ?? '', CHARGE, 'release index')
}

/** The damage kinds, the heal effect, the recall effects, the faint's flag and the charge's
 * release index; the generator adds a move's switch (gen5-bw2-switch.ts). */
export const flowNumbers = (input: FlowInput): Omit<FlowNumbers, keyof SwitchNumbers> => ({
  damageKinds: damageKinds(input.flowC),
  recoverEffect: recoverEffect(input.flowC),
  switchEffects: switchEffects(input.flowC),
  faintGaugeFlag: faintGaugeFlag(input.flowC),
  chargeRelease: chargeRelease(input.flowC),
})
