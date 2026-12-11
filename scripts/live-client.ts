// Showdown's own client on the build machine for live play (#185). The client's source is pinned
// by commit and by the SHA-256 of the tar `git archive` writes of it, as the Gen 5 page's sources
// are (scripts/gen5-sources.ts); the server's tar is pinned the same way, since the client's build
// compiles parts of it and the licences page offers both. The fetch extracts the client into
// .cache/showdown/client/ (out of the tracked tree), applies the edit list
// (scripts/live-client-edits.ts), writes the config below and builds with the client's own build
// under the guard (scripts/live-guard.ts). Nothing fetched or built is committed.
// Usage: node scripts/live-client.ts --fetch
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { archiveName, type Source } from './gen5-manifest.ts'
import { fetchInto, placeArchive } from './gen5-sources.ts'
import { clientConfig } from './live-client-config.ts'
import { editClient } from './live-client-edits.ts'
import { outputFaults } from './live-client-outputs.ts'
import {
  buildRecord,
  readRecord,
  RECORD_FILE,
  repositoryCommit,
  writeRecord,
} from './live-client-record.ts'
import {
  copyCheckout,
  GUARD_FILE,
  guarded,
  headOf,
  runStep,
  SHOWDOWN_COMMIT,
  SHOWDOWN_PATHS,
  SHOWDOWN_SOURCE,
  type Step,
} from './live-server.ts'
import { REPO_DIR } from './rom-paths.ts'

/** smogon/pokemon-showdown-client at 03.12.2026. */
export const CLIENT_SOURCE: Source = {
  name: 'pokemon-showdown-client',
  repository: 'https://github.com/smogon/pokemon-showdown-client',
  commit: 'ce010f8d7c2a526368797e381a5be6b12f23a17b',
  tar: 'ea8e83c316bd981bc8b90bb305b2ff183abca01e106c7dd444f4bd6db553287d',
  basis:
    'the commit the add-on and its change check (scripts/live-client-check.ts) were written against',
}

/** The server the client's build compiles from, at the commit live play runs. */
export const SERVER_SOURCE: Source = {
  name: 'pokemon-showdown',
  repository: SHOWDOWN_SOURCE,
  commit: SHOWDOWN_COMMIT,
  tar: 'ae22251ca24358ba8407fccaead6522b0335a977da1e40c395ce0c655fe2e0ba',
  basis: 'the commit scripts/live-server.ts fetches and builds',
}

const SHOWDOWN_CACHE = join(REPO_DIR, '.cache', 'showdown')

/** Where the fetch puts the client (its checkout, its bare repository and both archives), and the
 * server's checkout it builds from. */
export const CLIENT_PATHS = {
  root: SHOWDOWN_CACHE,
  client: join(SHOWDOWN_CACHE, 'client'),
  git: join(SHOWDOWN_CACHE, 'client-git'),
  sources: join(SHOWDOWN_CACHE, 'sources'),
  server: SHOWDOWN_PATHS.server,
}

/**
 * The install and the build, in the client's checkout. The install keeps the dev packages (the
 * build's compiler needs `source-map`) and runs no install script. The build runs with the guard in
 * every Node process; npm asks no registry about updates, and git stops at the cache folder, so
 * the build's version string never comes from this repository.
 */
export function buildSteps(env: NodeJS.ProcessEnv = process.env): Step[] {
  const home = {
    ...env,
    npm_config_update_notifier: 'false',
    GIT_CEILING_DIRECTORIES: SHOWDOWN_CACHE,
  }
  return [
    { command: 'npm', args: ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], env: home },
    {
      command: process.execPath,
      args: ['--import', GUARD_FILE, 'build', 'full', '--no-update'],
      env: guarded(home),
    },
  ]
}

/** The tools the fetch calls: git, the archive of a pinned source, and a step's run, which
 * resolves to the guard's refusals. The specs hand in fakes. */
export interface FetchTools {
  git: (args: string[]) => string
  archive: (dir: string, source: Source, folder: string) => Promise<number>
  run: (step: Step, cwd: string) => Promise<string[]>
}

/** One phase of the fetch, timed on its own. */
export interface Phase {
  readonly name: string
  run: () => Promise<void> | void
}

type FetchPaths = typeof CLIENT_PATHS

const FETCH_FIRST = 'run node scripts/live-server.ts --fetch first'

/** Throws unless the server's checkout at `dir` is at its pin and built. */
function checkServer(dir: string): void {
  if (!existsSync(join(dir, 'dist'))) throw new Error(`no Showdown build in ${dir}: ${FETCH_FIRST}`)
  const head = headOf(dir)
  if (head !== SHOWDOWN_COMMIT) {
    throw new Error(`the server is at ${String(head)}, not ${SHOWDOWN_COMMIT}: ${FETCH_FIRST}`)
  }
}

/** Throws with every fault of the built client, one to a line. */
function checkOutputs(client: string): void {
  const faults = outputFaults(client)
  if (faults.length > 0) throw new Error(`live-client: the build lacks\n${faults.join('\n')}`)
}

/** Places both archives by their pinned hashes: the client's from its bare repository, the
 * server's from its checkout. */
async function placeArchives(paths: FetchPaths, tools: FetchTools): Promise<void> {
  mkdirSync(paths.sources, { recursive: true })
  await tools.archive(paths.git, CLIENT_SOURCE, paths.sources)
  await tools.archive(paths.server, SERVER_SOURCE, paths.sources)
}

/** Extracts the client's verified archive into a fresh folder, without the archive's prefix. */
async function extractClient(paths: FetchPaths, tools: FetchTools): Promise<void> {
  rmSync(paths.client, { recursive: true, force: true })
  mkdirSync(paths.client, { recursive: true })
  const archive = join(paths.sources, archiveName(CLIENT_SOURCE))
  const args = ['-xzf', archive, '-C', paths.client, '--strip-components=1']
  await tools.run({ command: 'tar', args }, paths.root)
}

/** Writes the client's config from its example. */
function writeConfig(client: string): void {
  const config = join(client, 'config')
  const example = readFileSync(join(config, 'config-example.js'), 'utf8')
  writeFileSync(join(config, 'config.js'), clientConfig(example))
}

/** The server's checkout copied into the client for the build, and removed after it. */
const serverCopy = (paths: FetchPaths) => join(paths.client, 'caches', 'pokemon-showdown')

/** The phases up to an edited, configured client with the server copied in. */
function sourcePhases(paths: FetchPaths, tools: FetchTools): Phase[] {
  const fresh = () => !existsSync(join(paths.git, 'HEAD'))
  return [
    {
      name: 'server',
      run: () => {
        checkServer(paths.server)
      },
    },
    {
      name: 'fetch',
      run: () => {
        fetchInto(paths.git, CLIENT_SOURCE, fresh(), tools.git)
      },
    },
    { name: 'archives', run: () => placeArchives(paths, tools) },
    { name: 'extract', run: () => extractClient(paths, tools) },
    {
      name: 'edit',
      run: () => {
        const viewer = repositoryCommit((...args) => tools.git(['-C', REPO_DIR, ...args]))
        writeRecord(paths.client, buildRecord(editClient(paths.client), viewer))
      },
    },
    {
      name: 'config',
      run: () => {
        writeConfig(paths.client)
      },
    },
    {
      name: 'copy',
      run: () => {
        copyCheckout(paths.server, serverCopy(paths))
      },
    },
  ]
}

/** The install and the build, whose refusals by the guard go to `refused`, the output check, and
 * the copy of the server removed. */
function buildPhases(paths: FetchPaths, tools: FetchTools, refused: string[]): Phase[] {
  const steps = buildSteps().map((step, index) => ({
    name: index === 0 ? 'install' : 'build',
    run: async () => {
      refused.push(...(await tools.run(step, paths.client)))
    },
  }))
  return [
    ...steps,
    {
      name: 'check',
      run: () => {
        checkOutputs(paths.client)
      },
    },
    {
      name: 'clean',
      run: () => {
        rmSync(serverCopy(paths), { recursive: true, force: true })
      },
    },
  ]
}

/**
 * The fetch in order: the server's checkout checked before anything is fetched, the client fetched
 * by commit, both archives placed by their pinned hashes, the client's archive extracted afresh,
 * edited and configured, the server copied in for the build, the install and the build, the output
 * check, and the copy removed again. The build's refusals by the guard go to `refused`.
 */
export function fetchPhases(paths: FetchPaths, tools: FetchTools, refused: string[]): Phase[] {
  return [...sourcePhases(paths, tools), ...buildPhases(paths, tools, refused)]
}

const say = (line: string) => process.stdout.write(`live-client: ${line}\n`)

const REAL_TOOLS: FetchTools = {
  git: (args) =>
    execFileSync('git', args, {
      encoding: 'utf8',
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    }),
  archive: placeArchive,
  run: (step, cwd) => runStep(step, cwd, 'live-client'),
}

/** Fetches, edits and builds the client afresh, printing each phase's seconds, the guard's
 * refusals and the sizes on disk. */
async function fetchClient(): Promise<void> {
  const refused: string[] = []
  mkdirSync(CLIENT_PATHS.root, { recursive: true })
  for (const phase of fetchPhases(CLIENT_PATHS, REAL_TOOLS, refused)) {
    const started = performance.now()
    await phase.run()
    say(`${phase.name} in ${((performance.now() - started) / 1000).toFixed(1)} s`)
  }
  const record = readRecord(CLIENT_PATHS.client)
  for (const rule of record.rules) {
    const counts = Object.values(rule.files).join('+')
    say(`edit ${rule.id}: ${counts} places in ${String(Object.keys(rule.files).length)} files`)
  }
  say(`record ${RECORD_FILE} written for ${JSON.stringify(record.viewer)}`)
  say(`the guard refused ${String(refused.length)}`)
  for (const line of refused) say(line)
  const folders = [CLIENT_PATHS.client, join(CLIENT_PATHS.client, 'node_modules')]
  const sizes = execFileSync('du', ['-sh', ...folders, CLIENT_PATHS.sources], { encoding: 'utf8' })
  say(`sizes:\n${sizes.trimEnd()}`)
}

async function main(): Promise<void> {
  if (process.argv.includes('--fetch')) {
    await fetchClient()
    return
  }
  process.stderr.write('usage: node scripts/live-client.ts --fetch\n')
  process.exitCode = 2
}

if (import.meta.main) await main()
