// The errors' check (#158): an error of src/gen5/ names what is wrong and prints none of pokebw2's
// numbers, since the real specs run that code on the generated file and CI's log is public. The
// reader goes by syntax alone. ESLint lets a number into a message through a call alone, as
// `String(size)`, so each call in an error's message counts as a number printed, also behind a
// const of the module or an argument that one of its functions takes the text as. A call that
// prints something else stands in scripts/gen5-errors-ours.ts with its reason. A text that another
// module builds stays outside the check: that module's own specs hold it.
import { readFileSync } from 'node:fs'
import { relative } from 'node:path'

import ts from 'typescript'

import { codeFiles } from './gen5-derived-complete.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** A call in an error's message: the module below src/gen5/, the line and the call's text. */
export interface PrintedCall {
  readonly file: string
  readonly line: number
  readonly call: string
}

/** Every node below `node`, itself included. */
function nodesOf(node: ts.Node): ts.Node[] {
  const found = [node]
  ts.forEachChild(node, (child) => {
    found.push(...nodesOf(child))
  })
  return found
}

/** The name a function goes by in its module, also an arrow function's const. */
function functionName(node: ts.SignatureDeclaration): string | undefined {
  const named = ts.isVariableDeclaration(node.parent) ? node.parent.name : node.name
  return named && ts.isIdentifier(named) ? named.text : undefined
}

/** What the module's calls of `name` hand in at `place`. */
const handedIn = (module: ts.Node, name: string | undefined, place: number) =>
  nodesOf(module)
    .filter(ts.isCallExpression)
    .filter((call) => ts.isIdentifier(call.expression) && call.expression.text === name)
    .flatMap((call) => call.arguments[place] ?? [])

/** Whether a declaration gives `name` its value. */
const declares = (node: ts.Node, name: string): node is ts.VariableDeclaration =>
  ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name

/** The expressions that give an identifier its text: its const's or, for a parameter, those that
 * the module's calls hand in. The nearest function around it that declares the name counts. */
function sourcesOf(used: ts.Identifier): ts.Expression[] {
  for (let scope: ts.Node = used.parent; ; scope = scope.parent) {
    if (ts.isFunctionLike(scope)) {
      const name = functionName(scope)
      const place = scope.parameters.findIndex(
        (parameter) => parameter.name.getText() === used.text,
      )
      if (place >= 0) return handedIn(used.getSourceFile(), name, place)
    }
    if (ts.isFunctionLike(scope) || ts.isSourceFile(scope)) {
      const found = nodesOf(scope).filter((node) => declares(node, used.text))
      if (found.length > 0) return found.flatMap((node) => node.initializer ?? [])
    }
    if (ts.isSourceFile(scope)) return []
  }
}

/** The expressions whose text a message's expression takes in. */
function textsOf(node: ts.Expression): readonly ts.Expression[] {
  if (ts.isTemplateExpression(node)) return node.templateSpans.map((span) => span.expression)
  if (ts.isConditionalExpression(node)) return [node.whenTrue, node.whenFalse]
  if (ts.isBinaryExpression(node)) return [node.left, node.right]
  if (ts.isParenthesizedExpression(node)) return [node.expression]
  return ts.isIdentifier(node) ? sourcesOf(node) : []
}

/** The calls whose text a message takes in; `seen` ends a text that takes in itself. */
function callsIn(message: ts.Expression, seen = new Set<ts.Node>()): ts.CallExpression[] {
  if (seen.has(message)) return []
  seen.add(message)
  if (ts.isCallExpression(message)) return [message]
  return textsOf(message).flatMap((text) => callsIn(text, seen))
}

/** The message of an error that `node` makes, with `new` or without, or nothing. */
function messageOf(node: ts.Node): ts.Expression[] {
  if (!ts.isNewExpression(node) && !ts.isCallExpression(node)) return []
  return node.expression.getText().endsWith('Error') ? (node.arguments?.slice(0, 1) ?? []) : []
}

/** Every call in a message of the errors that a module makes, once each. */
export function printedCalls(file: string, text: string): PrintedCall[] {
  const module = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const calls = nodesOf(module)
    .flatMap(messageOf)
    .flatMap((message) => callsIn(message))
  return [...new Set(calls)].map((call) => ({
    file,
    line: module.getLineAndCharacterOfPosition(call.getStart()).line + 1,
    call: call.getText(),
  }))
}

/** Every call in a message of src/gen5/'s errors; its specs and fixtures stay out. */
export const gen5PrintedCalls = (): PrintedCall[] =>
  codeFiles()
    .map((path) => ({ path, file: relative(`${GEN5_PATHS.repo}/src/gen5`, path) }))
    .filter(({ file }) => !file.startsWith('..'))
    .flatMap(({ path, file }) => printedCalls(file, readFileSync(path, 'utf8')))

/** The calls that print no number of pokebw2, by reason: each as `file call`, or `file *` for all
 * the module's calls. */
export type OurCalls = Readonly<Record<string, readonly string[]>>

/** The calls that no reason covers, as `file:line call`, and the entries for a call gone. */
export function unexplained(
  found: readonly PrintedCall[],
  ours: OurCalls,
): { printed: string[]; stale: string[] } {
  const entries = new Set(Object.values(ours).flat())
  const namesOf = ({ file, call }: PrintedCall) => [`${file} ${call}`, `${file} *`]
  const used = new Set(found.flatMap(namesOf))
  return {
    printed: found
      .filter((printed) => !namesOf(printed).some((name) => entries.has(name)))
      .map(({ file, line, call }) => `${file}:${String(line)} ${call}`),
    stale: [...entries].filter((name) => !used.has(name)),
  }
}
