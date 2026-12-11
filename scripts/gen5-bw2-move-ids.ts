// The backend's hand lists of move IDs found by their declarations (#195). A top-level declaration
// of src/gen5/backend/ code that holds a Gen 5 move ID of @pkmn, as a string or as a key, lists
// moves by hand: TRAPPING_MOVES did so before the generator read the trapping moves from pokebw2's
// handlers. The guard (scripts/gen5-derived-complete.test.ts) holds each one to its handler in
// scripts/gen5-hand-lists.ts or to its reason in HAND_MOVE_IDS (scripts/gen5-derived-complete.ts).
// A string that names a kind of the battle script's events, as 'block' and 'transform' do, counts
// as no move. The scan reads our own code alone and shows no number of pokebw2.
import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import ts from 'typescript'

import { gen5 } from '../src/gen5/backend/names.ts'
import { EVENT_KINDS } from '../src/gen5/backend/rules.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const BACKEND = 'src/gen5/backend'

/** @pkmn's Gen 5 move IDs but those that name a kind of the battle script's events. */
const MOVE_IDS: ReadonlySet<string> = new Set(
  [...gen5.moves].map(({ id }) => id).filter((id) => !EVENT_KINDS.has(id)),
)

/** The text of a string or of a property's key, or undefined for any other node. */
function textOf(node: ts.Node): string | undefined {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text
  if (!ts.isPropertyAssignment(node)) return undefined
  return ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : undefined
}

/** Whether `node` or a node within it holds a move ID. */
function holdsMoveId(node: ts.Node): boolean {
  const text = textOf(node)
  if (text !== undefined && MOVE_IDS.has(text)) return true
  return ts.forEachChild(node, (child) => holdsMoveId(child) || undefined) ?? false
}

/** A top-level declaration's name and node. */
type Declared = readonly [string, ts.Node]

/** A module's top-level functions and variables, each with its name. */
function declarationsOf(source: ts.SourceFile): Declared[] {
  return source.statements.flatMap((statement): Declared[] => {
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      return [[statement.name.text, statement] as const]
    }
    if (!ts.isVariableStatement(statement)) return []
    return statement.declarationList.declarations.map(
      (declaration) => [declaration.name.getText(source), declaration] as const,
    )
  })
}

/** The names of the top-level declarations of the module `text` that hold a move ID. */
export function moveIdNames(text: string): string[] {
  const source = ts.createSourceFile('module.ts', text, ts.ScriptTarget.Latest, true)
  return declarationsOf(source)
    .filter(([, node]) => holdsMoveId(node))
    .map(([name]) => name)
}

/** A module of code, no spec and no fixtures module. */
const isCode = (file: string) =>
  file.endsWith('.ts') && !file.endsWith('.test.ts') && !file.endsWith('.fixtures.ts')

/** Every top-level declaration of the backend's code that holds a move ID, as `file name`. */
export const moveIdDeclarations = (): string[] =>
  readdirSync(join(GEN5_PATHS.repo, BACKEND))
    .filter(isCode)
    .sort()
    .flatMap((file) => {
      const text = readFileSync(join(GEN5_PATHS.repo, BACKEND, file), 'utf8')
      return moveIdNames(text).map((name) => `${BACKEND}/${file} ${name}`)
    })

/** A found declaration `file name` as scripts/gen5-hand-lists.ts names its lists. */
export function handListOf(found: string): string {
  const [file = '', name = ''] = found.split(' ')
  return `${name} in ${basename(file)}`
}

/** The found declarations that stand neither among `lists` nor among `reasons`, and the reasons
 * for a declaration that holds no move ID any more. */
export function moveIdFaults(
  found: readonly string[],
  lists: readonly string[],
  reasons: Readonly<Record<string, string>>,
): { unnamed: string[]; stale: string[] } {
  const unnamed = found.filter(
    (one) => !lists.includes(handListOf(one)) && !Object.hasOwn(reasons, one),
  )
  const stale = Object.keys(reasons).filter((one) => !found.includes(one))
  return { unnamed, stale }
}
