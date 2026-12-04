// The errors' check (#158): an error of src/gen5/ names what is wrong and prints none of pokebw2's
// numbers, since the real specs run that code on the generated file and CI's log is public. ESLint
// keeps a bare number out of a message, so a number comes in as a text, such as `String(size)`.
// Each part of a message that the walk (gen5-error-texts.ts) cannot follow to a text of the source
// counts as one. A part that prints something else stands in scripts/gen5-errors-ours.ts with its
// reason, under its function. The check does not see these:
// - a second part with a listed text in the same function, as another `String(i)`
// - a number in a value that the list holds as a name, as `entry.command` or a helper's `field`
// - what a spec or the page hands in to a helper that src/gen5/ or the scripts call too
// - a text that src/gen5/ returns, as a fault, and code outside it throws
// - a text that is put into an error's `message` once the error is made
// - an error class under another name, as `const Fail = RangeError`
// - a number set on the error itself, as `Object.assign(new Error('x'), { n })` does
import { relative } from 'node:path'

import ts from 'typescript'

import { codeFiles } from './gen5-derived-complete.ts'
import { functionName, nodesOf, programNames, unfollowed } from './gen5-error-texts.ts'
import { literalProgram } from './gen5-literals.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** A part of an error's message that no text of the source gives: its file below src/gen5/ or the
 * repository, the line, the function around it and its own text. */
export interface PrintedPart {
  readonly file: string
  readonly line: number
  readonly within: string
  readonly part: string
}

/** What an error that `node` makes takes in, with `new` or without: its message and its cause. */
function messageOf(node: ts.Node): readonly ts.Expression[] {
  if (!ts.isNewExpression(node) && !ts.isCallExpression(node)) return []
  return /Error$|^super$/.test(node.expression.getText()) ? (node.arguments ?? []) : []
}

/** The nearest function around a node that has a name, or the module. */
function withinOf({ parent }: ts.Node): string {
  if (ts.isSourceFile(parent)) return 'module'
  const name = ts.isFunctionLike(parent) ? functionName(parent) : undefined
  return name?.getText() ?? withinOf(parent)
}

/** Every unfollowed part in the messages of the errors that the modules `throwing` make, once
 * each; the program's modules `calling` are those whose calls count. */
export function printedParts(
  program: ts.Program,
  calling: readonly string[],
  throwing: (file: string) => boolean,
): PrintedPart[] {
  const modules = calling.flatMap((file) => program.getSourceFile(file) ?? [])
  const names = programNames(program.getTypeChecker(), modules)
  const parts = modules
    .filter(({ fileName }) => throwing(fileName))
    .flatMap(nodesOf)
    .flatMap(messageOf)
    .flatMap((message) => unfollowed(message, names))
  return [...new Set(parts)].map((part) => {
    const module = part.getSourceFile()
    return {
      file: module.fileName,
      line: module.getLineAndCharacterOfPosition(part.getStart()).line + 1,
      within: withinOf(part),
      part: part.getText().replace(/\s+/g, ' '),
    }
  })
}

const CODE = `${GEN5_PATHS.repo}/src/gen5/`

/** Every unfollowed part in the messages of src/gen5/'s errors; its specs and fixtures stay out. */
export function gen5PrintedParts(program = literalProgram(codeFiles())): PrintedPart[] {
  const inCode = (file: string) => file.startsWith(CODE)
  return printedParts(program, codeFiles(), inCode).map((printed) => {
    const { file } = printed
    return { ...printed, file: relative(inCode(file) ? CODE : GEN5_PATHS.repo, file) }
  })
}

/** The parts that print no number of pokebw2, by reason: each as `file function part`, or
 * `file *` for all the module's parts. */
export type OurParts = Readonly<Record<string, readonly string[]>>

/** The parts that no reason covers, as `file:line function part`, and the entries for one gone. */
export function unexplained(
  found: readonly PrintedPart[],
  ours: OurParts,
): { printed: string[]; stale: string[] } {
  const entries = new Set(Object.values(ours).flat())
  const namesOf = ({ file, within, part }: PrintedPart) => [
    `${file} ${within} ${part}`,
    `${file} *`,
  ]
  const used = new Set(found.flatMap(namesOf))
  return {
    printed: found
      .filter((printed) => !namesOf(printed).some((name) => entries.has(name)))
      .map(({ file, line, within, part }) => `${file}:${String(line)} ${within} ${part}`),
    stale: [...entries].filter((name) => !used.has(name)),
  }
}
