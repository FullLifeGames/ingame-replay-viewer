// Lays out a C struct of the pinned pokebw2 checkout as the ARM9's compiler does (#72), so the
// adapter's offsets come from its struct and not from a hand-written list. The rules are the ARM
// procedure call standard's (AAPCS, "Data types and alignment"): a scalar or pointer sits at a
// multiple of its size; a struct takes its largest member's alignment and pads its size to it; a
// bitfield takes the next free bits of a container of its declared type, lowest bits first on a
// little-endian target, and starts a new container when it would cross one, and an unnamed one
// only takes its bits. One rule is the game's compiler's own (MWCC, #97): a 64-bit scalar sits at
// a multiple of 4, not of 8, as pokebw2's TimeSigSave and FestMissionConfig show by their padding
// names and size comment. So is a second (#137): a typedef enum is a word, as MWCC gives an enum
// an int. A typedef of a function pointer is a pointer, as is one written as the member itself
// (`BOOL (*mainProc)(...)`, #223), a typedef of a scalar is that scalar, `const` changes nothing,
// and an array's length may be a define or an enum member of the source. A union or a struct that
// is written as the member itself is laid out in place (#241): a union's members share one place,
// and it takes its largest member's size and alignment; without a name, their fields join the
// struct around them. An array of either (#273) has the fields of its first element, and a type may
// name a `union tag { ... }` of the source as it may a struct. Members of any other shape (a struct
// by its tag, an unknown type) throw, unless the layout stops before them: a member's offset
// depends only on the members before it. One struct inside a union is also laid out by its body text alone (memberLayout,
// #109).
import type { FieldLayout, StructLayout } from '../src/gen5/bw2-numbers.ts'
import { closingBrace, defineValue, enumAround, literal, stripComments } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'

/** Sizes of the scalar types the battle structs use (pokebw2 include/types.h, ARM9). */
const SCALARS: Readonly<Record<string, number>> = {
  u8: 1,
  s8: 1,
  u16: 2,
  s16: 2,
  u32: 4,
  s32: 4,
  int: 4,
  BOOL: 4,
  u64: 8,
  s64: 8,
}
const POINTER = 4
/** No scalar sits at a multiple of more than a word on the game's compiler. */
const WORD = 4

interface Cursor {
  bit: number
  align: number
  fields: Record<string, FieldLayout>
}

const MEMBER = /^(?:const\s+)?(\w+)\s*(\*+)?\s*(\w+)\s*((?:\[[^\]]+\]\s*)*)(?::\s*(\d+))?$/
/** A function pointer written as the member itself, `R (*name)(...)`; no array of them. */
const FUNCTION_POINTER = /^(?:const\s+)?\w+\s*\**\s*\(\s*\*\s*(\w+)\s*\)\s*\([^()]*\)$/
const UNNAMED_BITS = /^(\w+)\s*:\s*(\d+)$/
/** A union or struct written as the member itself, `union { ... } name[n]` or without the name. */
const NESTED = /^(union|struct)\s*\{(.*)\}\s*(\w*)\s*((?:\[[^\]]+\]\s*)*)$/

/** The body of `struct name { ... }` or `union name { ... }`, or undefined without one. */
function taggedBody(code: string, kind: 'struct' | 'union', name: string): string | undefined {
  const tagged = new RegExp(`\\b${kind}\\s+${name}\\s*\\{`).exec(code)
  if (tagged === null) return undefined
  const open = tagged.index + tagged[0].length - 1
  return code.slice(open + 1, closingBrace(code, open) - 1)
}

/** The body of `struct name { ... }` or `typedef struct [tag] { ... } name;`. */
function structBody(code: string, name: string): string {
  const tagged = taggedBody(code, 'struct', name)
  if (tagged !== undefined) return tagged
  for (const typedef of code.matchAll(/\btypedef\s+struct\s*\w*\s*\{/g)) {
    const open = typedef.index + typedef[0].length - 1
    const close = closingBrace(code, open)
    if (new RegExp(`^\\s*${name}\\s*;`).test(code.slice(close)))
      return code.slice(open + 1, close - 1)
  }
  throw bw2Error(`no struct ${name} in the source`)
}

/** Places a bitfield; an unnamed one (`name` '') takes its bits and gets no field. */
function placeBits(cursor: Cursor, name: string, type: string, bits: number): void {
  const size = SCALARS[type]
  if (size === undefined) throw bw2Error(`the bitfield ${name} has the type ${type}, no scalar`)
  const width = size * 8
  let start = Math.floor(cursor.bit / width) * width
  if (cursor.bit + bits > start + width) start += width
  cursor.bit = Math.max(cursor.bit, start)
  if (name !== '') cursor.fields[name] = { offset: start / 8, size, bit: cursor.bit - start, bits }
  cursor.bit += bits
  cursor.align = Math.max(cursor.align, size)
}

/** Places `count` elements of `unit`; without a `name` (an anonymous union or struct) its fields
 * join the cursor's own. */
function placeWhole(cursor: Cursor, name: string, unit: StructLayout, count: number): void {
  const offset = Math.ceil(Math.ceil(cursor.bit / 8) / unit.align) * unit.align
  if (name !== '') cursor.fields[name] = { offset, size: unit.size * count }
  const prefix = name === '' ? '' : `${name}.`
  for (const [path, field] of Object.entries(unit.fields)) {
    cursor.fields[`${prefix}${path}`] = { ...field, offset: offset + field.offset }
  }
  cursor.bit = (offset + unit.size * count) * 8
  cursor.align = Math.max(cursor.align, unit.align)
}

/** True when `type` is a typedef of a function pointer, `typedef R (*type)(...)`. */
const isFunctionPointer = (code: string, type: string) =>
  new RegExp(`\\btypedef\\b[^;{}]*\\(\\s*\\*\\s*${type}\\s*\\)\\s*\\(`).test(code)

/** The scalar that `typedef <scalar> type;` names, or undefined. */
const scalarTypedef = (code: string, type: string) =>
  new RegExp(`\\btypedef\\s+(\\w+)\\s+${type}\\s*;`).exec(code)?.[1]

/** True when `type` is a typedef of an enum, `typedef enum [tag] { ... } type;`. */
const isEnumTypedef = (code: string, type: string) =>
  new RegExp(`\\btypedef\\s+enum\\s*\\w*\\s*\\{[^}]*\\}\\s*${type}\\s*;`).test(code)

function unitOf(code: string, type: string, pointer: boolean): StructLayout {
  if (pointer || isFunctionPointer(code, type)) return { size: POINTER, align: POINTER, fields: {} }
  if (isEnumTypedef(code, type)) return { size: WORD, align: WORD, fields: {} }
  const scalar = SCALARS[type] ?? SCALARS[scalarTypedef(code, type) ?? '']
  if (scalar === undefined) {
    const union = taggedBody(code, 'union', type)
    return union === undefined ? layoutOf(code, type) : unionOf(code, splitMembers(union))
  }
  return { size: scalar, align: Math.min(scalar, WORD), fields: {} }
}

/** One dimension: a literal, a `#define` of the source, or a member of one of its enums. */
function countOf(code: string, text: string): number {
  const name = text.trim()
  const plain = literal(name)
  if (plain !== undefined) return plain
  if (new RegExp(`^\\s*#define\\s+${name}\\b`, 'm').test(code)) return defineValue(code, name)
  if (!new RegExp(`\\benum\\b[^{;]*\\{[^}]*\\b${name}\\b`).test(code)) {
    throw bw2Error(`the array length ${name} is no literal, define or enum member`)
  }
  return enumAround(code, name)[name] ?? 0
}

/** The element count of `[a][b]...`, each by countOf. */
function lengthOf(code: string, dimensions: string): number {
  const counts = [...dimensions.matchAll(/\[([^\]]+)\]/g)].map(([, count = '']) =>
    countOf(code, count),
  )
  return counts.reduce((product, count) => product * count, 1)
}

/** The member as the reader places it: a function pointer as a plain pointer of its name. */
const placeable = (member: string) => member.replace(FUNCTION_POINTER, 'void *$1')

/** A union's layout: each member at its start, its size the largest one's, padded to the largest
 * alignment. */
function unionOf(code: string, members: readonly string[]): StructLayout {
  const units = members.map((member) => placeAll(code, [member]))
  const align = Math.max(...units.map((unit) => unit.align))
  const size = Math.ceil(Math.max(...units.map((unit) => unit.size)) / align) * align
  const fields = Object.fromEntries(units.flatMap((unit) => Object.entries(unit.fields)))
  return { size, align, fields }
}

/** Places a union or struct written as the member itself; returns its name, or ''. */
function placeNested(
  cursor: Cursor,
  code: string,
  [, kind, body = '', name = '', dimensions = '']: string[],
): string {
  const members = splitMembers(body)
  const unit = kind === 'union' ? unionOf(code, members) : placeAll(code, members)
  placeWhole(cursor, name, unit, lengthOf(code, dimensions))
  return name
}

/** Places one member; returns its name, or '' for an unnamed one. */
function placeMember(cursor: Cursor, code: string, member: string): string {
  const unnamed = UNNAMED_BITS.exec(member)
  if (unnamed !== null) {
    placeBits(cursor, '', unnamed[1] ?? '', Number(unnamed[2]))
    return ''
  }
  const nested = NESTED.exec(member)
  if (nested !== null) return placeNested(cursor, code, nested)
  if (/[{}]|\bunion\b|\bstruct\b/.test(member)) {
    throw bw2Error('a union or a nested struct cannot be laid out')
  }
  const match = MEMBER.exec(member)
  if (match === null) throw bw2Error('a member of another shape cannot be laid out')
  const [, type = '', stars, name = '', dimensions = '', bits] = match
  if (bits !== undefined) placeBits(cursor, name, type, Number(bits))
  else placeWhole(cursor, name, unitOf(code, type, stars !== undefined), lengthOf(code, dimensions))
  return name
}

/** The members of a struct's body text, each with its white space as single blanks and a function
 * pointer as `placeable` gives it; a `;` inside braces ends no member. */
function splitMembers(body: string): string[] {
  const members: string[] = []
  let depth = 0
  let from = 0
  for (const { 0: mark, index } of body.matchAll(/[{};]/g)) {
    if (mark !== ';') depth += mark === '{' ? 1 : -1
    else if (depth === 0) {
      members.push(body.slice(from, index))
      from = index + 1
    }
  }
  return [...members, body.slice(from)]
    .map((member) => placeable(member.trim().replace(/\s+/g, ' ')))
    .filter((member) => member !== '')
}

const membersOf = (code: string, name: string) => splitMembers(structBody(code, name))

function layoutOf(code: string, name: string, upTo?: string): StructLayout {
  const members = membersOf(code, name)
  if (upTo !== undefined && !members.some((member) => MEMBER.exec(member)?.[3] === upTo)) {
    throw bw2Error(`the struct ${name} has no member ${upTo}`)
  }
  return placeAll(code, members, upTo)
}

/** Lays out `members` in order as one struct, up to and with `upTo` if given. */
function placeAll(code: string, members: readonly string[], upTo?: string): StructLayout {
  const cursor: Cursor = { bit: 0, align: 1, fields: {} }
  for (const member of members) {
    if (placeMember(cursor, code, member) !== upTo) continue
    return { size: Math.ceil(cursor.bit / 8), align: cursor.align, fields: cursor.fields, upTo }
  }
  const size = Math.ceil(Math.ceil(cursor.bit / 8) / cursor.align) * cursor.align
  return { size, align: cursor.align, fields: cursor.fields }
}

/** The layout of the struct `name`, its nested structs' fields under dotted paths; with `upTo`,
 * only the members up to and with that one (`size` then ends with it). */
export function structLayout(source: string, name: string, upTo?: string): StructLayout {
  return layoutOf(stripComments(source), name, upTo)
}

/** The layout of a struct's body text `body` (the members between its braces), such as one
 * struct inside a union; types and defines come from `source`. */
export function memberLayout(source: string, body: string): StructLayout {
  return placeAll(stripComments(source), splitMembers(stripComments(body)))
}

/** The layout of the struct `name`, up to and with `upTo` if given; throws naming the struct and
 * each of `members` it lacks. */
export function checkedLayout(
  source: string,
  name: string,
  members: readonly string[],
  upTo?: string,
): StructLayout {
  const layout = structLayout(source, name, upTo)
  const missing = members.filter((member) => layout.fields[member] === undefined)
  if (missing.length > 0) throw bw2Error(`${name} lacks ${missing.join(', ')}`)
  return layout
}

/** The first member of the struct `name` as written, such as `BattleMonCore core`. */
export function firstMember(source: string, name: string): string {
  const [first] = membersOf(stripComments(source), name)
  if (first === undefined) throw bw2Error(`the struct ${name} has no members`)
  return first
}
