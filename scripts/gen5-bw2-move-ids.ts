// The backend's hand lists of move IDs found by their declarations (#195). A top-level declaration
// of src/gen5/backend/ code that holds a Gen 5 move ID of @pkmn, as a string or as a key, lists
// moves by hand: TRAPPING_MOVES did so before the generator read the trapping moves from pokebw2's
// handlers. The guard (scripts/gen5-derived-complete.test.ts) holds each one to its handler in
// scripts/gen5-hand-lists.ts or to an entry of HAND_MOVE_IDS (scripts/gen5-derived-complete.ts),
// which names the handlers of pokebw2 that serve its moves (`handlerFaults`) or gives a reason.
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

/** The move IDs that `node` and the nodes within it hold, each once. */
function moveIdsIn(node: ts.Node, found = new Set<string>()): ReadonlySet<string> {
  const text = textOf(node)
  if (text !== undefined && MOVE_IDS.has(text)) found.add(text)
  ts.forEachChild(node, (child) => {
    moveIdsIn(child, found)
  })
  return found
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

/** The top-level declarations of the module `text` that hold a move ID, each with its IDs. */
function movesByName(text: string): (readonly [string, readonly string[]])[] {
  const source = ts.createSourceFile('module.ts', text, ts.ScriptTarget.Latest, true)
  return declarationsOf(source).flatMap(([name, node]) => {
    const ids = [...moveIdsIn(node)]
    return ids.length > 0 ? [[name, ids] as const] : []
  })
}

/** The names of the top-level declarations of the module `text` that hold a move ID. */
export const moveIdNames = (text: string): string[] => movesByName(text).map(([name]) => name)

/** A module of code, no spec and no fixtures module. */
const isCode = (file: string) =>
  file.endsWith('.ts') && !file.endsWith('.test.ts') && !file.endsWith('.fixtures.ts')

/** Every top-level declaration of the backend's code that holds a move ID, as `file name`, with
 * the IDs it holds. */
export const declaredMoveIds = (): ReadonlyMap<string, readonly string[]> =>
  new Map(
    readdirSync(join(GEN5_PATHS.repo, BACKEND))
      .filter(isCode)
      .sort()
      .flatMap((file) => {
        const text = readFileSync(join(GEN5_PATHS.repo, BACKEND, file), 'utf8')
        return movesByName(text).map(([name, ids]) => [`${BACKEND}/${file} ${name}`, ids] as const)
      }),
  )

/** Every top-level declaration of the backend's code that holds a move ID, as `file name`. */
export const moveIdDeclarations = (): string[] => [...declaredMoveIds().keys()]

/** A reason that names the handlers of pokebw2 that serve a declaration's moves, and for a move
 * that none of them serves, a written reason `beside` them. */
export interface Served {
  readonly handlers: readonly string[]
  readonly beside?: Readonly<Record<string, string>>
}

/** What is wrong with the handlers that `entry` names for the declaration `found`, which holds the
 * moves `ids`; `served` gives the move IDs a handler serves. Every handler must serve one of them,
 * every move must be served or hold a reason beside, and no reason may stand beside a move that a
 * named handler serves or that the declaration holds no more. */
export function handlerFaults(
  found: string,
  ids: readonly string[],
  { handlers, beside = {} }: Served,
  served: (handler: string) => readonly string[],
): string[] {
  const byHandler = handlers.map((handler) => [handler, served(handler)] as const)
  const all = new Set(byHandler.flatMap(([, moves]) => moves))
  const idle = byHandler.flatMap(([handler, moves]) =>
    moves.some((id) => ids.includes(id)) ? [] : [`${handler} serves none of its moves`],
  )
  const unserved = ids.flatMap((id) =>
    all.has(id) || Object.hasOwn(beside, id) ? [] : [`no handler it names serves ${id}`],
  )
  const needless = Object.keys(beside).flatMap((id) => {
    if (!ids.includes(id)) return [`it holds no ${id}, which has a reason`]
    return all.has(id) ? [`a named handler serves ${id}, which holds a reason beside them`] : []
  })
  return [...idle, ...unserved, ...needless].map((fault) => `${found}: ${fault}`)
}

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
  reasons: Readonly<Record<string, unknown>>,
): { unnamed: string[]; stale: string[] } {
  const unnamed = found.filter(
    (one) => !lists.includes(handListOf(one)) && !Object.hasOwn(reasons, one),
  )
  const stale = Object.keys(reasons).filter((one) => !found.includes(one))
  return { unnamed, stale }
}
