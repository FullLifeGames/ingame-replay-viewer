import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { EDITS } from './live-client-edits.ts'
import {
  buildRecord,
  parseRecord,
  readRecord,
  RECORD_FILE,
  recordedRules,
  repositoryCommit,
  writeRecord,
} from './live-client-record.ts'

const folder = mkdtempSync(join(tmpdir(), 'live-client-record-'))
afterAll(() => {
  rmSync(folder, { recursive: true, force: true })
})

const COMMIT = 'c0ffee'.padEnd(40, '0')
const viewer = { commit: COMMIT }

describe("the viewer's commit", () => {
  const clean = (...args: string[]) => (args[0] === 'status' ? '' : `${COMMIT}\n`)

  it('names the commit of a clean tree', () => {
    expect(repositoryCommit(clean)).toEqual({ commit: COMMIT })
  })

  it('names no commit for a tree with changes, without git or for an odd answer', () => {
    const changed = (...args: string[]) => (args[0] === 'status' ? ' M scripts/x.ts\n' : COMMIT)
    const none = () => {
      throw new Error('spawn git ENOENT')
    }
    const odd = (...args: string[]) => (args[0] === 'status' ? '' : 'HEAD\n')
    expect(repositoryCommit(changed)).toEqual({ unknown: 'changes' })
    expect(repositoryCommit(none)).toEqual({ unknown: 'no git' })
    expect(repositoryCommit(odd)).toEqual({ unknown: 'no git' })
  })
})

describe('the record of the edit list', () => {
  it('lists each rule with its words, pattern, put and counts, and the commit', () => {
    const record = buildRecord(EDITS, viewer)
    expect(record.version).toBe(1)
    expect(record.viewer).toEqual(viewer)
    expect(record.rules.map(({ id }) => id)).toEqual(EDITS.map(({ id }) => id))
    const e3 = record.rules.find(({ id }) => id === 'E3')
    expect(e3).toEqual({
      id: 'E3',
      words: EDITS.find(({ id }) => id === 'E3')?.words,
      find: { source: '(?:https:)?\\/\\/play\\.pokemonshowdown\\.com\\/', flags: 'g' },
      put: '/',
      files: EDITS.find(({ id }) => id === 'E3')?.files,
    })
  })

  it('gives the same rules back after a write and a read', () => {
    mkdirSync(join(folder, 'client'), { recursive: true })
    writeRecord(join(folder, 'client'), buildRecord(EDITS, viewer))
    expect(RECORD_FILE).toBe('irv-edit-record.json')
    const record = readRecord(join(folder, 'client'))
    expect(record.viewer).toEqual(viewer)
    expect(recordedRules(record)).toEqual(EDITS)
  })

  it('keeps an unknown viewer commit as its reason', () => {
    const record = buildRecord(EDITS, { unknown: 'changes' })
    expect(parseRecord(JSON.stringify(record)).viewer).toEqual({ unknown: 'changes' })
  })

  it('throws by name on another version, a missing field or text that is no record', () => {
    const good = buildRecord(EDITS, viewer)
    const text = (value: unknown) => JSON.stringify(value)
    expect(() => parseRecord(text({ ...good, version: 2 }))).toThrow(
      'live-client-record: version 2, not 1',
    )
    const noViewer = { ...good, viewer: undefined }
    expect(() => parseRecord(text(noViewer))).toThrow('live-client-record: the viewer is missing')
    const noPut = { ...good, rules: [{ ...good.rules[0], put: undefined }] }
    expect(() => parseRecord(text(noPut))).toThrow('live-client-record: rule 0 lacks put')
    const badFiles = { ...good, rules: [{ ...good.rules[0], files: { a: 'x' } }] }
    expect(() => parseRecord(text(badFiles))).toThrow('live-client-record: rule 0 has a bad count')
    expect(() => parseRecord('not json')).toThrow('live-client-record: the record is no JSON')
    expect(() => parseRecord('[]')).toThrow('live-client-record: the record is no object')
  })

  it('throws naming the file when the record is missing', () => {
    writeFileSync(join(folder, 'other'), '')
    expect(() => readRecord(join(folder, 'none'))).toThrow(
      `live-client-record: no ${RECORD_FILE}; run node scripts/live-client.ts --fetch`,
    )
    expect(readFileSync(join(folder, 'client', RECORD_FILE), 'utf8')).toContain('"version": 1')
  })
})
