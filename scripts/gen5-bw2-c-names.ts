// The fixtures' C read by name (#195): the constants, defines and table cells of a fixture module
// that equal pokebw2's under the same name. The fixtures' guard compares a fixture by what its
// reader computes; a constant or a cell that no reader outputs escapes that compare, and this
// check catches it (scripts/gen5-fixtures-real.test.ts). Pure: the callers read the files.
//
// A define counts with a plain value: a literal or a shift, maybe negative, maybe in parentheses.
// An enum counts on from each explicit value and stops after an entry it cannot read. A table's
// cells count by their place in the flattened table, a name or a cast as no number. 0 and -1 never
// count: 0 is C's default, a cleared cell and an enum's first counted member, -1 the usual "none",
// and an invented enum or table shares them with the real one by construction. 1 to 3 count. A hit
// names the constant or the cell, never its value.
import ts from 'typescript'

import { enumLiteral, stripComments } from './gen5-bw2-c.ts'

/** The constants and tables of C texts by name: every value a constant gets, and each table's
 * definitions as their flattened cells. */
export interface CNames {
  readonly constants: ReadonlyMap<string, ReadonlySet<number>>
  readonly tables: ReadonlyMap<string, readonly (number | undefined)[][]>
}

const DEFINE = /^[ \t]*#define[ \t]+([A-Za-z_]\w*)[ \t]+(.+)$/gm
const ENUM = /\benum\b[^{;]*\{([^}]*)\}/g
const TABLE = /\b([A-Za-z_]\w*)\s*(?:\[[^\]]*\])+\s*=\s*\{/g
const MEMBER = /^([A-Za-z_]\w*)\s*(?:=\s*([\s\S]+))?$/

/** A plain C value: a literal or a shift, maybe negative, maybe in parentheses; else undefined. */
function cValue(text: string): number | undefined {
  const bare = text
    .trim()
    .replace(/^\(([\s\S]*)\)$/, '$1')
    .trim()
  if (!bare.startsWith('-')) return enumLiteral(bare)
  const magnitude = enumLiteral(bare.slice(1))
  return magnitude === undefined ? undefined : -magnitude
}

type Add = (name: string, value: number | undefined) => void

/** An enum's members, counted on from each explicit value; after an entry it cannot read, the
 * members it would count get no value. */
function enumMembers(body: string, add: Add): void {
  let next: number | undefined = 0
  for (const entry of body.split(',').map((part) => part.trim())) {
    if (entry === '') continue
    const [, name, explicit] = MEMBER.exec(entry) ?? []
    const value: number | undefined = explicit === undefined ? next : cValue(explicit)
    if (name !== undefined) add(name, value)
    next = name === undefined || value === undefined ? undefined : value + 1
  }
}

/** Every value each define and enum member of `text` gets. */
export function cConstants(text: string): Map<string, Set<number>> {
  const constants = new Map<string, Set<number>>()
  const add: Add = (name, value) => {
    if (value !== undefined) constants.set(name, (constants.get(name) ?? new Set()).add(value))
  }
  const code = stripComments(text)
  for (const [, name = '', value = ''] of code.matchAll(DEFINE)) add(name, cValue(value))
  for (const [, body = ''] of code.matchAll(ENUM)) enumMembers(body, add)
  return constants
}

/** The text inside the brace at `open`, up to its closing brace or the end of the text. */
function braced(code: string, open: number): string {
  let depth = 0
  for (let i = open; i < code.length; i += 1) {
    if (code[i] === '{') depth += 1
    if (code[i] === '}') depth -= 1
    if (depth === 0) return code.slice(open + 1, i)
  }
  return code.slice(open + 1)
}

/** Each table `name[...] = { ... }` of `text` by name, one list of flattened cells per definition. */
export function cTables(text: string): Map<string, (number | undefined)[][]> {
  const tables = new Map<string, (number | undefined)[][]>()
  const code = stripComments(text)
  for (const match of code.matchAll(TABLE)) {
    const name = match[1] ?? ''
    const cells = braced(code, match.index + match[0].length - 1)
      .replace(/[{}]/g, ',')
      .split(',')
      .map((cell) => cell.trim())
      .filter((cell) => cell !== '')
      .map(cValue)
    tables.set(name, [...(tables.get(name) ?? []), cells])
  }
  return tables
}

/** The constants and tables of texts read apart, merged by name: the real files. */
export function cNames(texts: readonly string[]): CNames {
  const constants = new Map<string, Set<number>>()
  const tables = new Map<string, (number | undefined)[][]>()
  for (const text of texts) {
    for (const [name, values] of cConstants(text)) {
      constants.set(name, new Set([...(constants.get(name) ?? []), ...values]))
    }
    for (const [name, found] of cTables(text))
      tables.set(name, [...(tables.get(name) ?? []), ...found])
  }
  return { constants, tables }
}

/** A value that names something: not 0 or -1, which the header says every enum and table shares. */
const counts = (value: number | undefined): value is number =>
  value !== undefined && value !== 0 && value !== -1

/** The cells of a fixture's table that equal the same cell of a real table of its name. */
function cellHits(name: string, cells: readonly (number | undefined)[], real: CNames): string[] {
  const definitions = real.tables.get(name) ?? []
  return cells.flatMap((value, index) =>
    counts(value) && definitions.some((realCells) => realCells[index] === value)
      ? [`${name}[${String(index)}]`]
      : [],
  )
}

/** The names of a fixture's texts, read together, whose value equals a real one under the same
 * name: `NAME` for a constant, `NAME[i]` for a table's i-th flattened cell. Sorted, names alone. */
export function byNameHits(fixtureTexts: readonly string[], real: CNames): string[] {
  const fixture = fixtureTexts.join('\n')
  const hits = new Set<string>()
  for (const [name, values] of cConstants(fixture)) {
    const realValues = real.constants.get(name)
    if ([...values].some((value) => counts(value) && realValues?.has(value))) hits.add(name)
  }
  for (const [name, definitions] of cTables(fixture)) {
    for (const hit of definitions.flatMap((cells) => cellHits(name, cells, real))) hits.add(hit)
  }
  return [...hits].sort()
}

/** The mark a template's substitution leaves: it reads as no number and as no name. */
const SUBSTITUTION = '@'

/** Every string and template of a TypeScript module's source, as its text; a template's
 * substitution becomes a mark that reads as no number. */
export function sourceTexts(source: string): string[] {
  const file = ts.createSourceFile('fixture.ts', source, ts.ScriptTarget.Latest)
  const texts: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) texts.push(node.text)
    if (ts.isTemplateExpression(node)) {
      const spans = node.templateSpans.map((span) => SUBSTITUTION + span.literal.text)
      texts.push(node.head.text + spans.join(''))
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return texts
}
