// The cross-check of the backend's lines (src/gen5/backend/lines.ts, #107, D9, and the tables
// beside it): each line's label is held against the message IDs its function puts in pokebw2 at
// its pin, so a pin that moves a line stops the generator by the line's label. The C files a line can live in are the roles of
// FLOW_SOURCES. The errors name the label, the function and the put, never the C they met, so they
// show no number of pokebw2.
import { GEN5_BAR_LINES } from '../src/gen5/backend/bar-lines.ts'
import { GEN5_CHARGE_LINES } from '../src/gen5/backend/charge-lines.ts'
import { GEN5_DOUBLES_LINES } from '../src/gen5/backend/doubles-lines.ts'
import { GEN5_EFFECT_LINES } from '../src/gen5/backend/effect-lines.ts'
import { type Gen5Line, GEN5_LINES } from '../src/gen5/backend/lines.ts'
import type { TextNumbers } from '../src/gen5/bw2-numbers.ts'
import { enumAround, literal, literalsIn, rowsOf, stripComments } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { bodyText, FLOW_SOURCES, type FlowInput, literalOf } from './gen5-bw2-flow.ts'

/** The text of the source a line's C lives in. */
function sourceText(input: FlowInput, file: string): string {
  const role = (Object.keys(FLOW_SOURCES) as (keyof FlowInput)[]).find(
    (key) => FLOW_SOURCES[key] === file,
  )
  if (role === undefined) throw bw2Error(`${file} is no source of the flow`)
  return input[role]
}

type Put = Gen5Line['source']['put']

/** The column of a message table that each kind of row holds its message in. */
const ROW_COLUMNS: Readonly<Partial<Record<Put, number>>> = { 'message row': 1, 'item row': 2 }

/** What a row holds in the place of a message it lacks. */
const NO_MESSAGE = '-1'

/** Each message a body puts as [command or string kind, message]: `PutMsg` by its command, and a
 * handler's `StrSetup` by the string kind's name, a literal kind resolved through the kinds'
 * enum of the flow. */
function putsOf(
  body: string,
  flowC: string,
  put: Exclude<Put, 'message literal' | 'message row' | 'item row'>,
): string[] {
  if (put !== 'StrSetup set') {
    const command = put.slice('PutMsg '.length)
    return [...body.matchAll(/BtlServerCmdQueue_PutMsg\([^,]+, (SC_MSG_\w+), ([^,)]+)/g)]
      .filter(([, sent]) => sent === command)
      .map(([, , message = '']) => message)
  }
  const kinds = enumAround(flowC, 'BTL_HANDLER_STRING_SET')
  return [...body.matchAll(/BattleHandler_StrSetup\([^,]+, ([^,]+), ([^,)]+)\)/g)]
    .filter(([, kind = '']) => (literal(kind) ?? kinds[kind]) === kinds.BTL_HANDLER_STRING_SET)
    .map(([, , message = '']) => message)
}

/** How a put names itself in an error. */
const putName = (put: Put) => (put === 'StrSetup set' ? 'set string' : put.replace(/^PutMsg /, ''))

/** The messages of a line's source as its C writes them: a table's by row (ROW_COLUMNS), a picker's every number literal (#109), any other function's by the put. */
function messagesOf(input: FlowInput, source: Gen5Line['source']): string[] {
  const text = sourceText(input, source.file)
  if (source.put === 'message row' || source.put === 'item row') {
    const column = ROW_COLUMNS[source.put] ?? 0
    const rows = rowsOf(stripComments(text), source.function)
    return rows.map((row) => row[column] ?? '').filter((message) => message !== NO_MESSAGE)
  }
  const body = bodyText(text, source.function)
  return source.put === 'message literal' ? literalsIn(body) : putsOf(body, input.flowC, source.put)
}

/** A message ID as a put writes it: a literal, or one literal shifted by another; throws by the
 * function's name otherwise. */
function messageId(message: string, fn: string, role: string): number {
  const [base = '', by, ...rest] = message.split('<<')
  if (by === undefined || rest.length > 0) return literalOf(message, fn, role)
  return literalOf(base, fn, role) << literalOf(by, fn, role)
}

/** The literal message IDs a line's function puts the way its line goes out, or its table holds. */
export function putIds(input: FlowInput, source: Gen5Line['source']): number[] {
  const fn = source.function
  const what = putName(source.put)
  const messages = messagesOf(input, source)
  if (messages.length === 0) throw bw2Error(`${fn} puts no ${what}`)
  return messages.map((message) => messageId(message, fn, `message of a ${what}`))
}

/** Throws by label when a line's label is missing from its bank or its index is none of the IDs
 * its function puts, so a pin that moves a line stops the generator (D9). */
export function checkLineSources(
  input: FlowInput,
  text: TextNumbers,
  lines: Readonly<Record<string, Gen5Line>>,
): void {
  for (const line of Object.values(lines)) {
    const id = text[line.bank][line.label]
    if (id === undefined) throw bw2Error(`the ${line.bank} bank has no ${line.label}`)
    if (!putIds(input, line.source).includes(id)) {
      throw bw2Error(`${line.label} is not what ${line.source.function} puts`)
    }
  }
}

/** The backend's tables of lines, by what the report calls them: the lines of hits, faints and
 * drags (#107, #108), the lines of the effects (#109), the lines of a double (#167) and the
 * lines of a two-turn move's charge (#225) and the lines of the menu's bars (#226). */
export const LINE_TABLES = {
  lines: GEN5_LINES,
  'effect lines': GEN5_EFFECT_LINES,
  'doubles lines': GEN5_DOUBLES_LINES,
  'charge lines': GEN5_CHARGE_LINES,
  'bar lines': GEN5_BAR_LINES,
}

/** Holds every line of every table to its C, or throws by label (D9). */
export function checkBackendLines(input: FlowInput, text: TextNumbers): void {
  for (const lines of Object.values(LINE_TABLES)) checkLineSources(input, text, lines)
}
