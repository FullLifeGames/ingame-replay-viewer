import { describe, expect, it } from 'vitest'

import { OUR_CALLS } from './gen5-errors-ours.ts'
import { gen5PrintedCalls, printedCalls, unexplained } from './gen5-errors.ts'

/** The calls that the errors of an invented module print. */
const callsOf = (...lines: string[]) =>
  printedCalls('invented.ts', lines.join('\n')).map(({ line, call }) => `${String(line)} ${call}`)

describe('the errors of src/gen5/', () => {
  it('print no number of pokebw2', () => {
    expect(unexplained(gen5PrintedCalls(), OUR_CALLS)).toEqual({ printed: [], stale: [] })
  })
})

describe('printedCalls', () => {
  it('names a number in the message of an error', () => {
    const thrown = 'throw new RangeError(`${name} takes ${String(size)} bytes`)'
    expect(callsOf('const name = "a"', thrown)).toEqual(['2 String(size)'])
  })

  it('names a number in an error made without `new`', () => {
    expect(callsOf('throw TypeError(hex(size))')).toEqual(['1 hex(size)'])
  })

  it('names a number behind a const, at the const', () => {
    const body = [
      'const room = many ? `${String(size)} bytes` : "one byte"',
      'throw new Error(room)',
    ]
    expect(callsOf('function fit(size: number) {', ...body, '}')).toEqual(['2 String(size)'])
  })

  it('names a number in a text that a call of the module hands in', () => {
    const fail = 'const fail = (at: number, what: string) => { throw new Error(`no ${what}`) }'
    expect(callsOf(fail, 'fail(hex(1), `client ${hex(id)}`)')).toEqual(['2 hex(id)'])
  })

  it('leaves names, conditions and texts outside an error alone', () => {
    expect(
      callsOf(
        'const note = `${String(size)} bytes`',
        'if (fits(size)) throw new Error(size > max(1) ? `${entry.name} is full` : "no room")',
      ),
    ).toEqual([])
  })

  it('ends on a text that takes in itself', () => {
    const more = 'function more(what: string) { more(what); throw new Error(what) }'
    expect(callsOf(more, 'more(hex(1))')).toEqual(['2 hex(1)'])
  })
})

describe('unexplained', () => {
  const found = [{ file: 'a.ts', line: 3, call: 'String(line)' }]

  it('takes a call with a reason, or a whole module with one', () => {
    for (const call of ['String(line)', '*']) {
      const ours = { "the log's line": [`a.ts ${call}`] }
      expect(unexplained(found, ours)).toEqual({ printed: [], stale: [] })
    }
  })

  it('names a call without a reason and a reason without its call', () => {
    const ours = { "the log's line": ['a.ts String(size)', 'b.ts *'] }
    const printed = ['a.ts:3 String(line)']
    expect(unexplained(found, ours)).toEqual({ printed, stale: ['a.ts String(size)', 'b.ts *'] })
  })
})
