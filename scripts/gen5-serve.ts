// The Gen 5 spike page's servers (#72). By default Vite's dev server on src/web/gen5/, for the
// shot script, with /emulatorjs/* served from the fetched packages in .cache/gen5/emulatorjs/site/
// (scripts/gen5-fetch.ts), /saves/* from src/web/gen5/saves/ alone and /source/* from the source
// archives in .cache/gen5/sources/ (scripts/gen5-sources.ts), /licences.html made from them
// (scripts/gen5-licences-read.ts), /gen5-build/* the two files of build/gen5/ that the page reads
// (src/gen5/build-files.ts, #111), /gen5-core/* our own build of the core
// (scripts/gen5-core-build.ts, #266), and the page's unpacker bundled into one classic script
// (scripts/gen5-built.ts, #79). With --built it builds the page and serves the build instead,
// for the user's own check (scripts/gen5-built.ts). Every answer is cross-origin isolated, which
// the core's thread build needs. Both bind to 127.0.0.1 unless the command line says --host.
// --built --live adds live play (#178, scripts/live-serve.ts): the built page again as the live
// page at /live/, the bare live page and the add-on beside it, the stand-in for Showdown's client
// on its own port, the local Showdown server with its random player on 127.0.0.1 alone (node
// scripts/live-server.ts --fetch first), and Showdown's own client on a port of its own once node
// scripts/live-client.ts --fetch has built it, at two ports, so that two windows of one PC have a
// name each (#247); it prints the address of the start page. With Emerald's outputs built (build/rom/ and build/wasm/)
// it also serves Emerald's live page at /live/emerald/ (scripts/live-emerald-build.ts); without
// them it says what is missing and goes on with Black 2. Each --also <origin> adds another address
// of the server to the add-on's header, such as the https address of a proxy in front of it, and
// each --also-client <origin> another address of Showdown's own client (#248).
// Ctrl-C or a closed terminal ends them all.
// Usage: node scripts/gen5-serve.ts [--host] | --built [--host] [--port N] [--live]
//          [--also <origin>] [--also-client <origin>]
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'

import { createServer, type InlineConfig, type Plugin, type ViteDevServer } from 'vite'

import {
  BUILT_PORT,
  buildGen5Page,
  builtServerOptions,
  type BuiltServerOptions,
  bundleUnpacker,
  startBuiltServer,
} from './gen5-built.ts'
import { UNPACKER_PATH } from '../src/gen5/unpacker.ts'
import { BUILD_PREFIX } from '../src/gen5/build-files.ts'
import { SAVES_PREFIX } from '../src/gen5/save-file.ts'
import {
  type BuildFolders,
  buildFileFor,
  ISOLATION,
  LICENCES_PAGE,
  OWN_CORE_PREFIX,
  ownCoreFileFor,
  savesFileFor,
  sendFile,
  SITE_PREFIX,
  siteFileFor,
  SOURCE_PREFIX,
  sourceFileFor,
} from './gen5-files.ts'
import { licencesHtml } from './gen5-licences.ts'
import { readLicencesInput } from './gen5-licences-read.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { prepareEmerald } from './live-emerald-build.ts'
import { emeraldFolders } from './live-emerald-files.ts'
import { buildLivePages, LIVE_FOLDERS, LIVE_PORTS, startLive, type Live } from './live-serve.ts'
import { onEndSignals } from './live-server-group.ts'

/** Lane a's port (plan section 0); Vite moves to the next free one above it if it is taken. */
const PORT = 5183

const LICENCES_PATH = `/${LICENCES_PAGE}`

/** Vite's own deny list, plus what /@fs/ must never reach: outputs, fetched files, dumps, saves.
 * Vite checks it for files under the root too, so the saves' own middleware answers first. */
const FS_DENY = [
  '.env',
  '.env.*',
  '*.{crt,pem,key,p12,pfx,cer,der}',
  '**/.git/**',
  `${GEN5_PATHS.repo}/build/**`,
  `${GEN5_PATHS.repo}/.cache/**`,
  '**/*.nds',
  '**/*.sav',
]

type Middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => void

/** Answers the requests under `prefix` with the file `fileOf` maps, or a 404; passes the rest. */
function mount(prefix: string, fileOf: (url: string) => string | undefined): Middleware {
  return (req, res, next) => {
    const url = req.url ?? ''
    if (!url.startsWith(prefix)) {
      next()
      return
    }
    sendFile(res, fileOf(url), url.split('?')[0] ?? '')
  }
}

/** Answers `path` with the text `make` gives, made afresh on each request, as `type`; a 500
 * that says why when it cannot be made. Passes the rest. A text made at once is sent at once. */
function madeMount(path: string, type: string, make: () => string | Promise<string>): Middleware {
  return (req, res, next) => {
    if ((req.url ?? '').split('?')[0] !== path) {
      next()
      return
    }
    const head = { ...ISOLATION, 'Cache-Control': 'no-store' }
    const fail = (error: unknown) => {
      res.writeHead(500, { ...head, 'Content-Type': 'text/plain' })
      res.end(`gen5: ${error instanceof Error ? error.message : String(error)}`)
    }
    const send = (text: string) => {
      res.writeHead(200, { ...head, 'Content-Type': type })
      res.end(text)
    }
    let made: string | Promise<string>
    try {
      made = make()
    } catch (error) {
      fail(error)
      return
    }
    if (typeof made === 'string') send(made)
    else void made.then(send, fail)
  }
}

/** Answers /licences.html with `page`, the licences page the build writes (#79). */
export const licencesMount = (page: () => string): Middleware =>
  madeMount(LICENCES_PATH, 'text/html', page)

/** Answers the page's unpacker (src/gen5/core-unpack.ts) with `script`, the one classic script
 * the build writes beside the page (scripts/gen5-built.ts). */
export const unpackerMount = (script: () => Promise<string>): Middleware =>
  madeMount(UNPACKER_PATH, 'text/javascript', script)

/** Answers the two build files the page reads from `folders` (#111); /@fs/ refuses build/. */
export const buildMount = (folders: BuildFolders = GEN5_PATHS): Middleware =>
  mount(BUILD_PREFIX, (url) => buildFileFor(url, folders))

/** Answers our own core alone under its folder, or a 404 where nobody built it (#266). */
export const ownCoreMount = (ownCore: string = GEN5_PATHS.ownCore): Middleware =>
  mount(OWN_CORE_PREFIX, (url) => ownCoreFileFor(url, ownCore))

/** The seven mounts answer before Vite's own middlewares. */
const emulatorjsMount: Plugin = {
  name: 'gen5-emulatorjs',
  configureServer(server) {
    server.middlewares.use(mount(SITE_PREFIX, (url) => siteFileFor(url, GEN5_PATHS.site)))
    server.middlewares.use(mount(SAVES_PREFIX, (url) => savesFileFor(url, GEN5_PATHS.saves)))
    server.middlewares.use(mount(SOURCE_PREFIX, (url) => sourceFileFor(url, GEN5_PATHS.sources)))
    server.middlewares.use(buildMount())
    server.middlewares.use(ownCoreMount())
    server.middlewares.use(licencesMount(() => licencesHtml(readLicencesInput(GEN5_PATHS.sources))))
    server.middlewares.use(unpackerMount(bundleUnpacker))
  },
}

/** The dev server's config; `host` true listens on every interface. */
export function gen5ServerConfig(host: boolean): InlineConfig {
  return {
    configFile: false,
    root: GEN5_PATHS.page,
    cacheDir: join(GEN5_PATHS.runs, '..', 'vite-cache'),
    logLevel: 'warn',
    plugins: [emulatorjsMount],
    server: {
      host: host ? true : '127.0.0.1',
      port: PORT,
      headers: ISOLATION,
      fs: { deny: FS_DENY },
    },
  }
}

/** Starts the page's dev server; `host` true listens on every interface. */
export async function startGen5Server(host = false): Promise<ViteDevServer> {
  const server = await createServer(gen5ServerConfig(host))
  await server.listen()
  return server
}

/** Lists what the guard refused Showdown's processes, once they have ended. */
function sayRefused(live: Live): void {
  const refused = live.showdown.refused()
  process.stdout.write(`gen5-serve: stopped; the guard refused ${String(refused.length)}\n`)
  for (const line of refused) process.stdout.write(`${line}\n`)
}

/**
 * Starts live play; Ctrl-C, SIGTERM or a closed terminal's SIGHUP ends it, Showdown's processes
 * included, lists what the guard refused them, then ends the process.
 */
async function serveLive({ host, also = [], alsoClient = [] }: BuiltServerOptions): Promise<Live> {
  await buildLivePages(LIVE_FOLDERS.serve)
  const say = (line: string) => process.stdout.write(`${line}\n`)
  const folders = emeraldFolders(LIVE_FOLDERS.serve)
  const emerald = (await prepareEmerald(folders, say)) ? { emerald: folders } : {}
  const further = { also, alsoClient }
  const live = await startLive({ host, folder: LIVE_FOLDERS.serve, ...further, ...emerald })
  onEndSignals(() => {
    void live
      .stop()
      .then(() => {
        sayRefused(live)
      })
      .finally(() => process.exit(0))
  })
  return live
}

/** Where two players on one PC begin (#247, scripts/live-start.ts). */
export function startLine(host: boolean): string {
  const at = host ? '<this machine>' : '127.0.0.1'
  return `gen5-serve: two players on one PC start at http://${at}:${String(LIVE_PORTS.client)}/start`
}

async function serveBuilt(argv: readonly string[]): Promise<void> {
  const options = builtServerOptions(argv)
  await buildGen5Page()
  const live = options.live ? await serveLive(options) : undefined
  await startBuiltServer(options, GEN5_PATHS, live?.routes)
  const where = options.host ? 'every interface' : '127.0.0.1'
  process.stdout.write(
    `gen5-serve: the built page on ${where}, port ${String(options.port)} (default ${String(BUILT_PORT)})\n`,
  )
  if (live === undefined) return
  process.stdout.write(
    `gen5-serve: live play at /live/, the stand-in on ${where}, port ${String(LIVE_PORTS.standIn)}, ` +
      `Showdown on 127.0.0.1, port ${String(LIVE_PORTS.showdown)}\n`,
  )
  if (live.client === undefined) return
  process.stdout.write(
    `gen5-serve: Showdown's client on ${where}, port ${String(LIVE_PORTS.client)}\n` +
      `${startLine(options.host)}\n`,
  )
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2)
  if (argv.includes('--built')) {
    await serveBuilt(argv)
    return
  }
  const server = await startGen5Server(argv.includes('--host'))
  server.printUrls()
}

if (import.meta.main) await main()
