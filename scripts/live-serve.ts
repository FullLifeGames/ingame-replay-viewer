// Live play's servers (#178). The page server (scripts/gen5-built.ts with --live) asks the live
// routes first: /live/addon.user.js, the add-on with a header for the address it was asked under;
// /live/, the built Gen 5 page, whose assets the page server answers beside it; and
// /live/text.html with its assets, the bare live page built into build/live/. The stand-in server
// plays Showdown's client for the practice battle: / and /battle-* answer the stand-in page, and its
// battle socket goes through the pipe (scripts/live-pipe.ts) to the local Showdown server, which
// listens on loopback alone. startLive starts Showdown, the random player and the stand-in, and
// loads the guard (scripts/live-guard.ts) into its own process first, so the process that serves
// them reaches no host off the machine either.
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { join } from 'node:path'

import { build, runnerImport } from 'vite'

import { ADDON_SCRIPT, LIVE_PAGE_PATH } from '../src/web/practice/live-names.ts'
import { BUILT_PORT, type LiveRoutes } from './gen5-built.ts'
import { decodedPath, inFolder, ISOLATION, sendFile } from './gen5-files.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { addonHeader, bundleAddon, plainHost } from './live-addon.ts'
import type * as LiveOpponent from './live-opponent.ts'
import { pipeUpgrade } from './live-pipe.ts'
import { startShowdown, type ShowdownServer } from './live-server.ts'
import { REPO_DIR } from './rom-paths.ts'

/** The page server, the stand-in for Showdown's client, and the local Showdown server. */
export const LIVE_PORTS = { page: BUILT_PORT, standIn: 5185, showdown: 5190 }

const LIVE_PATHS = {
  pages: join(REPO_DIR, 'src', 'web', 'practice'),
  built: join(REPO_DIR, 'build', 'live'),
  opponent: join(import.meta.dirname, 'live-opponent.ts'),
}
const LIVE_PREFIX = LIVE_PAGE_PATH
/** The bare live page beside the Gen 5 page, for the practice battle's e2e (D10). */
const BARE_PAGE = 'text.html'
const ASSETS = 'assets/'
const ADDON_PATH = `${LIVE_PREFIX}${ADDON_SCRIPT}`

/** How long the random player may take to get its name once Showdown listens. */
const NAMED_MS = 30_000

/** Builds the live page and the stand-in page into build/live/, with paths relative to each. */
export async function buildLivePages(): Promise<void> {
  await build({
    configFile: false,
    root: LIVE_PATHS.pages,
    base: './',
    cacheDir: join(REPO_DIR, 'build', 'live-vite-cache'),
    logLevel: 'warn',
    publicDir: false,
    build: {
      outDir: LIVE_PATHS.built,
      emptyOutDir: true,
      rolldownOptions: {
        input: {
          live: join(LIVE_PATHS.pages, 'live.html'),
          showdown: join(LIVE_PATHS.pages, 'showdown.html'),
        },
      },
    },
  })
}

interface LiveRoutesOptions {
  /** The add-on's bundle (scripts/live-addon.ts), without its header. */
  addonCode: string
  /** When the add-on was bundled, in ms: its version in the header. */
  builtAt: number
  standInPort: number
  /** The built pages; build/live/ by default. */
  folder?: string
  /** The built Gen 5 page; build/gen5/page/ by default. */
  gen5Folder?: string
}

/** A plain-text answer, uncached. */
function sendText(res: ServerResponse, status: number, text: string): void {
  res.writeHead(status, { ...ISOLATION, 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' })
  res.end(text)
}

/** The add-on for the address the request names: our page there, the stand-in beside it, and
 * Showdown's battle pages. */
function sendAddon(req: IncomingMessage, res: ServerResponse, options: LiveRoutesOptions): void {
  const host = plainHost(req.headers.host)
  if (host === undefined) {
    sendText(res, 400, 'live: open the add-on under the address of the page server')
    return
  }
  const name = host.replace(/:\d+$/, '')
  const header = addonHeader({
    pageOrigin: `http://${host}`,
    practiceOrigin: `http://${name}:${String(options.standInPort)}`,
    showdown: true,
    builtAt: options.builtAt,
  })
  res.writeHead(200, {
    ...ISOLATION,
    'Content-Type': 'text/javascript; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(`${header}${options.addonCode}`)
}

/** The file for a path under LIVE_PREFIX: the Gen 5 page, the bare page, or one of its assets. */
function livePageFile(path: string, folder: string, gen5Folder: string): string | undefined {
  const inside = path.slice(LIVE_PREFIX.length)
  if (inside === '') return join(gen5Folder, 'index.html')
  if (inside === BARE_PAGE) return join(folder, 'live.html')
  if (!inside.startsWith(ASSETS)) return undefined
  return inFolder(join(folder, ASSETS), inside.slice(ASSETS.length))
}

/** The page server's live routes: they answer every path under /live/ and pass the rest. */
export function liveRoutes(options: LiveRoutesOptions): LiveRoutes {
  const folder = options.folder ?? LIVE_PATHS.built
  const gen5Folder = options.gen5Folder ?? GEN5_PATHS.built
  return (req, res) => {
    const path = decodedPath(req.url ?? '/')
    if (path === LIVE_PREFIX.slice(0, -1)) {
      res.writeHead(301, { ...ISOLATION, Location: LIVE_PREFIX, 'Cache-Control': 'no-store' })
      res.end()
      return true
    }
    if (path?.startsWith(LIVE_PREFIX) !== true) return false
    if (path === ADDON_PATH) sendAddon(req, res, options)
    else sendFile(res, livePageFile(path, folder, gen5Folder), path)
    return true
  }
}

/** The stand-in's file for a path: its page at / and at each battle's address, or an asset. */
function standInFile(path: string | undefined, folder: string): string | undefined {
  if (path === undefined) return undefined
  if (path === '/' || /^\/battle-[a-z0-9-]+$/.test(path)) return join(folder, 'showdown.html')
  if (!path.startsWith(`/${ASSETS}`)) return undefined
  return inFolder(join(folder, ASSETS), path.slice(ASSETS.length + 1))
}

/** Resolves once `server` listens on `port`: on every interface with `host`, else on loopback. */
function listen(server: Server, port: number, host: boolean): Promise<Server> {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host ? undefined : '127.0.0.1', () => {
      resolve(server)
    })
  })
}

interface StandInOptions {
  /** Listen on every interface, for the user's devices; else loopback only. */
  host: boolean
  port: number
  /** The local Showdown server's port on 127.0.0.1. */
  showdownPort: number
  /** The built pages; build/live/ by default. */
  folder?: string
}

/** Starts the stand-in for Showdown's client; resolves once it listens. */
export function startStandIn(options: StandInOptions): Promise<Server> {
  const folder = options.folder ?? LIVE_PATHS.built
  const server = createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { ...ISOLATION, Allow: 'GET, HEAD' })
      res.end()
      return
    }
    const path = decodedPath(req.url ?? '/')
    sendFile(res, standInFile(path, folder), path ?? '')
  })
  server.on('upgrade', pipeUpgrade(options.showdownPort))
  return listen(server, options.port, options.host)
}

interface LiveOptions {
  /** Let the stand-in listen on every interface; Showdown stays on loopback. */
  host: boolean
  ports?: typeof LIVE_PORTS
  /** The random player's seed. */
  seed?: number
  /** Gets each line the Showdown server writes. */
  log?: (line: string) => void
}

export interface Live {
  /** For the page server (scripts/gen5-built.ts). */
  routes: LiveRoutes
  showdown: ShowdownServer
  opponent: LiveOpponent.Opponent
  standIn: Server
  /** Ends the player, the stand-in and Showdown with every process it started. */
  stop(): Promise<void>
}

/** Rejects with `what` when `promise` has not resolved within `ms`. */
async function within<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`live-serve: ${what} within ${String(ms / 1000)} s`))
    }, ms)
  })
  try {
    return await Promise.race([promise, late])
  } finally {
    clearTimeout(timer)
  }
}

/** Starts the random player through Vite's module runner: src/live/ imports without extensions. */
async function startPlayer(showdown: ShowdownServer, options: LiveOptions, port: number) {
  const runner = { configFile: false as const, logLevel: 'silent' as const }
  const { module } = await runnerImport<typeof LiveOpponent>(LIVE_PATHS.opponent, runner)
  const seed = options.seed === undefined ? {} : { seed: options.seed }
  const opponent = module.startOpponent({ port, ...seed, signInKey: showdown.signInKey })
  await within(opponent.named, NAMED_MS, 'the random player got no name')
  return opponent
}

/** Starts live play beside the page server: Showdown, its random player and the stand-in. */
export async function startLive(options: LiveOptions): Promise<Live> {
  await import('./live-guard.ts')
  const ports = options.ports ?? LIVE_PORTS
  const log = options.log === undefined ? {} : { log: options.log }
  const showdown = startShowdown({ port: ports.showdown, ...log })
  let opponent: LiveOpponent.Opponent | undefined
  try {
    await showdown.ready
    opponent = await startPlayer(showdown, options, ports.showdown)
    const { code } = await bundleAddon()
    const routes = liveRoutes({ addonCode: code, builtAt: Date.now(), standInPort: ports.standIn })
    const standIn = await startStandIn({
      host: options.host,
      port: ports.standIn,
      showdownPort: ports.showdown,
    })
    const player = opponent
    const stop = async () => {
      player.stop()
      standIn.closeAllConnections()
      standIn.close()
      await showdown.stop()
    }
    return { routes, showdown, opponent, standIn, stop }
  } catch (error) {
    opponent?.stop()
    await showdown.stop()
    throw error
  }
}
