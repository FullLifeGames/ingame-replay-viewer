// What the licences page of Showdown's own client (#185, D3) reads: the viewer's commit by git at
// the client server's start, the two source archives' sizes, the files of js/lib/ and
// style/fonts/ the two index pages load with each one's leading comment, and the licence texts of
// the client and of the server. scripts/live-client-licences.ts builds the page from it; the
// client server (scripts/live-client-serve.ts) reads it once when it starts.
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { archiveName, type Source } from './gen5-manifest.ts'
import type { Archive } from './gen5-licences.ts'
import type { RepoGit } from './gen5-licences-read.ts'
import { CLIENT_SOURCE, SERVER_SOURCE } from './live-client.ts'
import { EDITS, type EditRule, PLAY } from './live-client-edits.ts'
import { REPO_DIR } from './rom-paths.ts'

/** The viewer's commit the client server runs from, or why the page names none. */
export type ViewerCommit = { commit: string } | { unknown: 'changes' | 'no git' }

/** A file of js/lib/ or style/fonts/ that a page loads, or a style sheet that loads a font: what
 * loads it, and its leading comment when it has one. */
export interface LoadedFile {
  /** Relative to the client's site. */
  path: string
  by: readonly string[]
  notice: string | undefined
}

export interface ClientLicencesInput {
  viewer: ViewerCommit
  edits: readonly EditRule[]
  archives: readonly Archive[]
  loaded: readonly LoadedFile[]
  /** The client's LICENSE. */
  agpl: string
  /** The server's LICENSE. */
  mit: string
}

/** Where the page's inputs lie: the client's checkout, the server's checkout and the archives
 * (CLIENT_PATHS in scripts/live-client.ts). */
export interface ClientLicencesPaths {
  checkout: string
  serverCheckout: string
  sources: string
}

/** The archives the client server offers under /source/, in the page's order. */
export const CLIENT_ARCHIVES: readonly Source[] = [CLIENT_SOURCE, SERVER_SOURCE]

const FETCH_FIRST = 'run node scripts/live-client.ts --fetch'

const BLOCK_COMMENT = /^\/\*[^]*?\*\//
/** Line comments with the blank lines between them. */
const LINE_COMMENTS = /^\/\/[^\n]*(?:\n[ \t\r]*(?:\/\/[^\n]*)?)*/

/** The comment a file opens with, after a byte order mark and white space: one block comment or a
 * run of line comments; undefined for none. */
export function leadingComment(text: string): string | undefined {
  const start = text.replace(/^\uFEFF?\s*/, '')
  return (BLOCK_COMMENT.exec(start) ?? LINE_COMMENTS.exec(start))?.[0].trimEnd()
}

/** Git in the viewer's repository. */
const viewerGit: RepoGit = (...args) =>
  execFileSync('git', ['-C', REPO_DIR, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })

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

/** The index pages of the client's site, as the client server answers them. */
const PAGES = ['caches/index-old.html', 'caches/index-new.html']
const LIB_SCRIPT = /<script\b[^>]*\bsrc="\/?(js\/lib\/[^"?#]+)/g
/** A style sheet a page links, by a tag or by the new page's own linkStyle call. */
const STYLE_SHEET = /(?:<link\b[^>]*\bhref=|\blinkStyle\()["']\/?(style\/[^"'?#/]+\.css)/g
const FONT = /url\(\s*['"]?(fonts\/[^'")?#]+)/g

/** The first group of every match of `pattern` in `text`. */
const matchesOf = (pattern: RegExp, text: string): string[] =>
  [...text.matchAll(pattern)].map((match) => match[1] ?? '')

/** Adds `loader` to what loads each of `paths`. */
function addLoads(loads: Map<string, string[]>, paths: readonly string[], loader: string): void {
  for (const path of paths) {
    const by = loads.get(path) ?? []
    if (!by.includes(loader)) by.push(loader)
    loads.set(path, by)
  }
}

/** `bytes` as UTF-8, or as Latin-1 for a file that is no valid UTF-8, such as a font. */
function decoded(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('latin1').decode(bytes)
  }
}

/** Reads `path` of the site; throws by name when it is not there. */
function readLoaded(site: string, path: string, by: readonly string[]): string {
  try {
    return decoded(readFileSync(join(site, path)))
  } catch (error) {
    throw new Error(`live-client-licences: ${path} is loaded by ${by.join(', ')} but missing`, {
      cause: error,
    })
  }
}

/** The files of js/lib/ the two pages load and of style/fonts/ their style sheets load, with each
 * style sheet that loads a font, sorted by path; throws when one is missing. */
export function loadedFiles(site: string): LoadedFile[] {
  const loads = new Map<string, string[]>()
  const sheets = new Map<string, string[]>()
  for (const page of PAGES) {
    const text = readFileSync(join(site, page), 'utf8')
    addLoads(loads, matchesOf(LIB_SCRIPT, text), page)
    addLoads(sheets, matchesOf(STYLE_SHEET, text), page)
  }
  for (const [sheet, pages] of sheets) {
    const fonts = matchesOf(FONT, readLoaded(site, sheet, pages)).map((font) => `style/${font}`)
    if (fonts.length === 0) continue
    for (const page of pages) addLoads(loads, [sheet], page)
    addLoads(loads, fonts, sheet)
  }
  return [...loads]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([path, by]) => ({ path, by, notice: leadingComment(readLoaded(site, path, by)) }))
}

/** Each archive of CLIENT_ARCHIVES in `sources` with its size; throws when one is missing. */
function archivesIn(sources: string): Archive[] {
  return CLIENT_ARCHIVES.map((source) => {
    const stat = statSync(join(sources, archiveName(source)), { throwIfNoEntry: false })
    if (stat?.isFile() !== true) {
      throw new Error(`live-client-licences: no ${archiveName(source)}; ${FETCH_FIRST}`)
    }
    return { source, bytes: stat.size }
  })
}

/** The page's inputs, read once; the viewer's commit through `git`, git in the viewer's repository
 * by default. */
export function readClientLicences(
  paths: ClientLicencesPaths,
  git: RepoGit = viewerGit,
): ClientLicencesInput {
  return {
    viewer: repositoryCommit(git),
    edits: EDITS,
    archives: archivesIn(paths.sources),
    loaded: loadedFiles(join(paths.checkout, PLAY)),
    agpl: readFileSync(join(paths.checkout, 'LICENSE'), 'utf8'),
    mit: readFileSync(join(paths.serverCheckout, 'LICENSE'), 'utf8'),
  }
}
