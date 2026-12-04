import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { OUR_PARTS } from './gen5-errors-ours.ts'
import { gen5PrintedParts, printedParts, unexplained } from './gen5-errors.ts'

/** The compiler reads src/gen5/, the scripts and their imports: 10 s beside another heavy run. */
const PROGRAM_LIMIT = 120_000

/** The parts that the errors of invented modules print, each given by its lines. */
function partsOfModules(modules: Readonly<Record<string, readonly string[]>>): string[] {
  const options = { noLib: true, allowImportingTsExtensions: true, noEmit: true }
  const files = Object.keys(modules)
  const host = ts.createCompilerHost(options, true)
  host.fileExists = (file) => file in modules
  host.readFile = (file) => modules[file]?.join('\n')
  host.getSourceFile = (file, target) => {
    const text = host.readFile(file)
    return text === undefined ? undefined : ts.createSourceFile(file, text, target, true)
  }
  const program = ts.createProgram({ rootNames: files, options, host })
  return printedParts(program, files, () => true).map(({ line, part }) => `${String(line)} ${part}`)
}

/** The parts that the errors of an invented module print. */
const partsOf = (...lines: string[]) => partsOfModules({ '/invented.ts': lines })

describe('the errors of src/gen5/', () => {
  it('print no number of pokebw2', { timeout: PROGRAM_LIMIT }, () => {
    expect(unexplained(gen5PrintedParts(), OUR_PARTS)).toEqual({ printed: [], stale: [] })
  })
})

describe('printedParts', () => {
  it('names a number in the message of an error', () => {
    const thrown = 'throw new RangeError(`${name} takes ${String(size)} bytes`)'
    expect(partsOf('const name = "a"', thrown)).toEqual(['2 String(size)'])
  })

  it('names a number in an error made without `new`', () => {
    expect(partsOf('throw TypeError(hex(size))')).toEqual(['1 hex(size)'])
  })

  it('names a number behind a const, at the const', () => {
    const body = [
      'const room = many ? `${String(size)} bytes` : "one byte"',
      'throw new Error(room)',
    ]
    expect(partsOf('function fit(size: number) {', ...body, '}')).toEqual(['2 String(size)'])
  })

  it('names a number in a text that a call of the module hands in', () => {
    const fail = 'const fail = (at: number, what: string) => { throw new Error(`no ${what}`) }'
    expect(partsOf(fail, 'fail(hex(1), `client ${hex(id)}`)')).toEqual(['2 hex(id)'])
  })

  it('leaves names, conditions and texts outside an error alone', () => {
    expect(
      partsOf(
        'const note = `${String(size)} bytes`',
        'const name = "a"',
        'if (fits(size)) throw new Error(size > max(1) ? `${name} is full` : "no room")',
      ),
    ).toEqual([])
  })

  it.each([
    ['a `let`', '3 text', 'let text = "room"', 'text = String(size)', 'throw new Error(text)'],
    ['a property', '2 note.text', 'const note = { text: hex(1) }', 'throw new Error(note.text)'],
    ['a const of a pattern', '2 text', 'const { text } = { text: hex(1) }', 'throw Error(text)'],
    ["a loop's variable", '1 text', 'for (const text of sizes.map(hex)) throw new Error(text)'],
    ['a cast', '1 hex(1)', 'throw new Error(hex(1) as string)'],
    ['a cause', '1 { cause: hex(1) }', 'throw new Error("no room", { cause: hex(1) })'],
  ])('names what it cannot follow: %s', (_shape, named, ...lines) => {
    expect(partsOf(...lines)).toEqual([named])
  })

  it.each([
    ['an options object', '1 what', 'function fail({ what }) { throw new Error(what) }'],
    ['a method', '1 what', 'const on = { fail(what) { throw new Error(what) } }'],
    ['a default', '1 hex(1)', 'function fail(size, what = hex(1)) { throw new Error(what) }'],
    ['a changed one', '1 what', 'function fail(what) { what += hex(1); throw Error(what) }'],
    [
      "a loop's",
      '1 what',
      'function fail(what) { for (what of sizes.map(hex)) throw Error(what) }',
    ],
    ['one without calls', '1 what', 'export function fail(what) { throw new Error(what) }'],
  ])("names a helper's text that it cannot follow: %s", (_shape, named, helper) => {
    const calls = helper.startsWith('export') ? '' : 'fail("no room", "none")'
    expect(partsOf(helper, calls)).toEqual([named])
  })

  it("names a number that another module's call hands in", () => {
    const fail = 'export function fail(what: string) { throw new Error(what) }'
    const calls = ['import { fail } from "./fail.ts"', 'fail(`client ${hex(id)}`)', 'fail("none")']
    expect(partsOfModules({ '/fail.ts': [fail], '/calls.ts': calls })).toEqual(['2 hex(id)'])
  })

  it('names the text of a function that also goes elsewhere than into a call', () => {
    const fail = 'function fail(what: string) { throw new Error(what) }'
    for (const use of ['sizes.map(hex).forEach(fail)', 'const on = { fail }', 'fail(...sizes)']) {
      expect(partsOf(fail, 'fail("none")', use)).toEqual(['1 what'])
    }
  })

  it('leaves a value alone whose type lists its texts', () => {
    const fail = 'const fail = (side: "near" | "far") => { throw new Error(`no ${side} one`) }'
    expect(partsOf(fail, 'sides.forEach(fail)')).toEqual([])
  })

  it('ends on a text that takes in itself', () => {
    const more = 'function more(what: string) { more(what); throw new Error(what) }'
    expect(partsOf(more, 'more(hex(1))')).toEqual(['2 hex(1)'])
  })
})

describe('unexplained', () => {
  const found = [{ file: 'a.ts', line: 3, within: 'at', part: 'String(line)' }]

  it('takes a part with a reason, or a whole module with one', () => {
    for (const part of ['at String(line)', '*']) {
      const ours = { "the log's line": [`a.ts ${part}`] }
      expect(unexplained(found, ours)).toEqual({ printed: [], stale: [] })
    }
  })

  // Scene: the reason for one function's `String(line)` must not cover another function's.
  it('names a part without a reason and a reason without its part', () => {
    const ours = { "the log's line": ['a.ts fit String(line)', 'b.ts *'] }
    const printed = ['a.ts:3 at String(line)']
    expect(unexplained(found, ours)).toEqual({
      printed,
      stale: ['a.ts fit String(line)', 'b.ts *'],
    })
  })
})
