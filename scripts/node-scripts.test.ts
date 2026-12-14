import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

// Node runs a script with its types stripped and resolves no import without its file ending, where
// Vite, vitest and tsc do. So an import that every spec resolves can still keep a script from
// starting: this spec walks each script that Node starts, by the modules Node loads for it.

const ROOT = resolve(import.meta.dirname, '..')

/** The scripts that Node starts: those package.json runs, and those whose own usage line says
 * `node scripts/<name>`. The rest are modules, some of them loaded through Vite alone. */
const STARTED = readdirSync(import.meta.dirname).filter((name) => {
  if (!name.endsWith('.ts') || /\.(test|fixtures)\.ts$/.test(name)) return false
  const own = readFileSync(join(import.meta.dirname, name), 'utf8')
  return `${readFileSync(join(ROOT, 'package.json'), 'utf8')}\n${own}`.includes(
    `node scripts/${name}`,
  )
})

/** Whether Node loads what `statement` names: an import or export of types alone goes away with the
 * types. */
function loadedBy(statement: ts.Statement): string | undefined {
  const from = ts.isImportDeclaration(statement)
    ? statement.importClause?.phaseModifier !== ts.SyntaxKind.TypeKeyword
    : ts.isExportDeclaration(statement) && !statement.isTypeOnly
  if (!from) return undefined
  const { moduleSpecifier } = statement as ts.ImportDeclaration | ts.ExportDeclaration
  return moduleSpecifier && ts.isStringLiteral(moduleSpecifier) ? moduleSpecifier.text : undefined
}

const read = new Map<string, readonly string[]>()

/** The relative imports of `file` that Node loads. */
function importsOf(file: string): readonly string[] {
  const known = read.get(file)
  if (known !== undefined) return known
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest)
  const found = source.statements
    .map(loadedBy)
    .filter((name): name is string => name?.startsWith('.') === true)
  read.set(file, found)
  return found
}

/** The imports that Node cannot resolve from `script` on, each as "file: import". */
function unresolved(script: string): string[] {
  const seen = new Set([join(import.meta.dirname, script)])
  const missing: string[] = []
  for (const file of seen) {
    for (const name of importsOf(file)) {
      const path = resolve(dirname(file), name)
      if (!existsSync(path) || !/\.\w+$/.test(name))
        missing.push(`${relative(ROOT, file)}: ${name}`)
      else if (path.endsWith('.ts')) seen.add(path)
    }
  }
  return missing
}

describe('the scripts that Node starts', () => {
  it('holds the runs of both games', () => {
    expect(STARTED).toEqual(expect.arrayContaining(['gen5-replay.ts', 'rom-build.ts']))
  })

  it.each(STARTED)('resolves every import of %s', (script) => {
    expect(unresolved(script)).toEqual([])
  })
})
