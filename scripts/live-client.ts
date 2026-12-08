// Showdown's own client on the build machine for live play (#185). The client's source is pinned
// by commit and by the SHA-256 of the tar `git archive` writes of it, as the Gen 5 page's sources
// are (scripts/gen5-sources.ts); the server's tar is pinned the same way, since the client's build
// compiles parts of it and the licences page offers both. The fetch extracts the client into
// .cache/showdown/client/ (out of the tracked tree), applies the edit list
// (scripts/live-client-edits.ts), writes the config below and builds with the client's own build
// under the guard (scripts/live-guard.ts). Nothing fetched or built is committed.
// Usage: node scripts/live-client.ts --fetch      (the fetch and build follow in #185's next step)
import { join } from 'node:path'

import type { Source } from './gen5-manifest.ts'
import { GUARD_FILE, guarded, SHOWDOWN_COMMIT, SHOWDOWN_SOURCE, type Step } from './live-server.ts'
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

/** Where the fetch puts the client: its checkout, its bare repository and both archives. */
export const CLIENT_PATHS = {
  root: SHOWDOWN_CACHE,
  client: join(SHOWDOWN_CACHE, 'client'),
  git: join(SHOWDOWN_CACHE, 'client-git'),
  sources: join(SHOWDOWN_CACHE, 'sources'),
}

/** The markers between which the client's build writes its own configuration, in place. */
export const AUTOCONFIG_MARKERS = [
  '/*** Begin automatically generated configuration ***/',
  '/*** End automatically generated configuration ***/',
] as const

/** Our lines: the same file serves every address, so the client talks to the server it came from.
 * No `httpport`, so the new client keeps to plain HTTP; not registered, so the old client joins
 * none of Showdown's rooms. */
const OUR_CONFIG = [
  '// Written by scripts/live-client.ts: the client talks to the server that serves it.',
  'Config.routes.client = location.host;',
  "Config.defaultserver = { id: 'local', host: location.hostname, port: Number(location.port) || 80, registered: false };",
]

/** The client's config: its example verbatim, the empty autoconfig block, then our lines, which
 * come after the block so that they win over what the build writes into it. */
export function clientConfig(example: string): string {
  const head = example.endsWith('\n') ? example : `${example}\n`
  return `${head}${[...AUTOCONFIG_MARKERS, ...OUR_CONFIG].join('\n')}\n`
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

function main(): void {
  process.stderr.write(
    'usage: node scripts/live-client.ts --fetch\n' +
      "live-client: the fetch and the build follow in #185's next step\n",
  )
  process.exitCode = 2
}

if (import.meta.main) main()
