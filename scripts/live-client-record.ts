// The build's record of the edit list (#196, R49): what the fetch applied to the client's source
// (scripts/live-client.ts, phase `edit`) and the viewer's commit it ran from. The fetch writes it
// beside the client's checkout files, outside the folder the client server serves, and the licences
// page prints it (scripts/live-client-licences-read.ts), so the page lists what the build did and
// not what today's table says. A record of another version or shape fails by name.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { RepoGit } from './gen5-licences-read.ts'
import type { EditRule } from './live-client-edits.ts'

/** The record's file, relative to the client's checkout. */
export const RECORD_FILE = 'irv-edit-record.json'
const RECORD_VERSION = 1

/** The viewer's commit the build ran from, or why the page names none. */
export type ViewerCommit = { commit: string } | { unknown: 'changes' | 'no git' }

/** One rule as the record keeps it: its pattern as source and flags. */
interface RecordedRule {
  readonly id: string
  readonly words: string
  readonly find: { readonly source: string; readonly flags: string }
  readonly put: string
  readonly files: Readonly<Record<string, number>>
}

export interface EditRecord {
  readonly version: 1
  readonly viewer: ViewerCommit
  readonly rules: readonly RecordedRule[]
}

const FETCH_FIRST = 'run node scripts/live-client.ts --fetch'

/** The commit of a clean tree, never a guess: a tree with changes, no git, or an answer that is
 * no full commit gives none. */
export function repositoryCommit(git: RepoGit): ViewerCommit {
  try {
    if (git('status', '--porcelain').trim() !== '') return { unknown: 'changes' }
    const commit = git('rev-parse', 'HEAD').trim()
    return /^[0-9a-f]{40}$/.test(commit) ? { commit } : { unknown: 'no git' }
  } catch {
    return { unknown: 'no git' }
  }
}

/** The record of `rules` applied at `viewer`. */
export function buildRecord(rules: readonly EditRule[], viewer: ViewerCommit): EditRecord {
  return {
    version: RECORD_VERSION,
    viewer,
    rules: rules.map(({ id, words, find, put, files }) => ({
      id,
      words,
      find: { source: find.source, flags: find.flags },
      put,
      files,
    })),
  }
}

/** The rules of a record as the edit list holds them. */
export function recordedRules(record: EditRecord): EditRule[] {
  return record.rules.map(({ id, words, find, put, files }) => ({
    id,
    words,
    find: new RegExp(find.source, find.flags),
    put,
    files,
  }))
}

/** Writes the record into the client's checkout at `root`. */
export function writeRecord(root: string, record: EditRecord): void {
  writeFileSync(join(root, RECORD_FILE), `${JSON.stringify(record, null, 2)}\n`)
}

const fault = (what: string) => new Error(`live-client-record: ${what}`)
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function viewerOf(value: unknown): ViewerCommit {
  if (!isObject(value)) throw fault('the viewer is missing')
  if (typeof value.commit === 'string') return { commit: value.commit }
  if (value.unknown === 'changes' || value.unknown === 'no git') return { unknown: value.unknown }
  throw fault('the viewer names no commit and no reason')
}

function ruleOf(value: unknown, index: number): RecordedRule {
  if (!isObject(value)) throw fault(`rule ${String(index)} is no object`)
  const { id, words, find, put, files } = value
  for (const [name, field] of Object.entries({ id, words, put })) {
    if (typeof field !== 'string') throw fault(`rule ${String(index)} lacks ${name}`)
  }
  if (!isObject(find) || typeof find.source !== 'string' || typeof find.flags !== 'string') {
    throw fault(`rule ${String(index)} lacks find`)
  }
  if (!isObject(files)) throw fault(`rule ${String(index)} lacks files`)
  for (const count of Object.values(files)) {
    if (!Number.isInteger(count)) throw fault(`rule ${String(index)} has a bad count`)
  }
  return value as unknown as RecordedRule
}

/** The record in `text`; throws by name on text that is no record of this version. */
export function parseRecord(text: string): EditRecord {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw fault('the record is no JSON')
  }
  if (!isObject(value)) throw fault('the record is no object')
  if (value.version !== RECORD_VERSION) {
    throw fault(`version ${String(value.version)}, not ${String(RECORD_VERSION)}`)
  }
  const viewer = viewerOf(value.viewer)
  if (!Array.isArray(value.rules)) throw fault('the rules are missing')
  return { version: RECORD_VERSION, viewer, rules: value.rules.map(ruleOf) }
}

/** The record in the client's checkout at `root`; throws by name when it is not there. */
export function readRecord(root: string): EditRecord {
  let text: string
  try {
    text = readFileSync(join(root, RECORD_FILE), 'utf8')
  } catch (error) {
    throw new Error(`live-client-record: no ${RECORD_FILE}; ${FETCH_FIRST}`, { cause: error })
  }
  return parseRecord(text)
}
