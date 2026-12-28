import type * as Fs from 'node:fs'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { coreQuery, readNumbers } from './gen5-moment-session.ts'

// The generated file as a refused one: numbers of another pokebw2 commit. Every other file reads
// as it is.
vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal<typeof Fs>()
  const readFileSync = ((path: Parameters<typeof fs.readFileSync>[0], ...rest: [never]) =>
    String(path).endsWith('build/gen5/bw2.json')
      ? JSON.stringify({ pokebw2: { commit: 'another' } })
      : fs.readFileSync(path, ...rest)) as typeof fs.readFileSync
  return { ...fs, readFileSync, default: { ...fs, readFileSync } }
})

// Scene (#266): the same run on our own core and on the published one, to compare their marks.
describe('coreQuery', () => {
  it('asks for the published core beside what the run asks for, and leaves our own unnamed', () => {
    expect(coreQuery('', 'emulatorjs')).toBe('?core=emulatorjs')
    expect(coreQuery('?live=1', 'emulatorjs')).toBe('?live=1&core=emulatorjs')
    expect(coreQuery('?live=1', undefined)).toBe('?live=1')
  })

  it('refuses another name, which the page would take for our own', () => {
    expect(() => coreQuery('', 'stock')).toThrow('GEN5_CORE takes emulatorjs, not "stock"')
  })
})

// Scene: a run script that refuses the numbers names itself by its file, so the line says which
// script read them, not "this page".
describe('readNumbers', () => {
  const argv = [...process.argv]
  afterEach(() => {
    process.argv = [...argv]
  })

  it('names the run script by its file when it refuses the numbers', () => {
    process.argv = [argv[0] ?? 'node', '/anywhere/scripts/gen5-replay.ts']
    expect(() => readNumbers()).toThrow(/, and scripts\/gen5-replay\.ts reads pokebw2 /)
  })

  it('names the page when no script runs', () => {
    process.argv = [argv[0] ?? 'node']
    expect(() => readNumbers()).toThrow(/, and this page reads pokebw2 /)
  })
})
