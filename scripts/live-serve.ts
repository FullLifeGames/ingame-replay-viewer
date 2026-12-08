// Live play's servers (#178). The page server (scripts/gen5-built.ts with --live) asks the live
// routes first: /live/addon.user.js, the add-on with a header for the address it was asked under;
// /live/, the built Gen 5 page, whose assets the page server answers beside it; and
// /live/text.html with its assets, the bare live page. The stand-in server plays Showdown's client
// for the practice battle: / and /battle-* answer the stand-in page, /teams.json the sample teams
// (scripts/live-teams.ts), and its battle socket goes through the pipe (scripts/live-pipe.ts) to the
// local Showdown server, which listens on loopback alone. startLive starts Showdown, the random
// player and the stand-in, and loads the guard (scripts/live-guard.ts) into its own process first,
// so the process that serves them reaches no host off the machine either. With the client's port
// it starts Showdown's own client too (scripts/live-client-serve.ts), once it is built. The pages
// build into a folder of each user's own (LIVE_FOLDERS): the servers of gen5-serve.ts, the e2e and
// the run never share one.
import type { KeyObject } from 'node:crypto'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { join } from 'node:path'

import { build, runnerImport } from 'vite'

import {
  ADDON_SCRIPT,
  LIVE_PAGE_PATH,
  PICKED_TEAM_PATH,
  PRACTICE_TEAMS_PATH,
} from '../src/web/practice/live-names.ts'
import { BUILT_PORT, type LiveRoutes } from './gen5-built.ts'
import { decodedPath, inFolder, ISOLATION, sendFile } from './gen5-files.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { addonHeader, bundleAddon, plainHost } from './live-addon.ts'
import { CLIENT_PATHS } from './live-client.ts'
import { startBuiltClient } from './live-client-serve.ts'
import type * as LiveOpponent from './live-opponent.ts'
import { listen, pipeUpgrade } from './live-pipe.ts'
import { startShowdown, type ShowdownServer } from './live-server.ts'
import type * as LiveTeams from './live-teams.ts'
import type { PackedTeam } from './live-teams.ts'
import { REPO_DIR } from './rom-paths.ts'

/** The ports of live play; without `client` it starts no server of Showdown's own client. */
interface LivePorts {
  page: number
  standIn: number
  showdown: number
  client?: number
}

/** The page server, the stand-in for Showdown's client, the local Showdown server and Showdown's
 * own client (scripts/live-client-serve.ts). */
export const LIVE_PORTS = { page: BUILT_PORT, standIn: 5185, showdown: 5190, client: 5189 }

const LIVE_PATHS = {
  pages: join(REPO_DIR, 'src', 'web', 'practice'),
  opponent: join(import.meta.dirname, 'live-opponent.ts'),
  teams: join(import.meta.dirname, 'live-teams.ts'),
}

/** The built live pages of each user: gen5-serve.ts --live, the practice e2e, and a run. */
export const LIVE_FOLDERS = {
  serve: join(REPO_DIR, 'build', 'live'),
  e2e: join(REPO_DIR, 'build', 'live-e2e'),
  run: join(REPO_DIR, 'build', 'live-run'),
}
const LIVE_PREFIX = LIVE_PAGE_PATH
/** The bare live page beside the Gen 5 page, for the practice battle's e2e (D10). */
const BARE_PAGE = 'text.html'
const ASSETS = 'assets/'
const ADDON_PATH = `${LIVE_PREFIX}${ADDON_SCRIPT}`

/** How long the random player may take to get its name once Showdown listens. */
const NAMED_MS = 30_000

/** Builds the live page and the stand-in page into `outDir`, emptied first, with paths relative to
 * each. Each folder has a cache of its own beside it. */
export async function buildLivePages(outDir: string): Promise<void> {
  await build({
    configFile: false,
    root: LIVE_PATHS.pages,
    base: './',
    cacheDir: `${outDir}-vite-cache`,
    logLevel: 'warn',
    publicDir: false,
    build: {
      outDir,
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
  /** The port of Showdown's own client, when it runs. */
  clientPort?: number
  /** The built pages (LIVE_FOLDERS). */
  folder: string
  /** The built Gen 5 page; build/gen5/page/ by default. */
  gen5Folder?: string
}

/** A plain-text answer, uncached. */
function sendText(res: ServerResponse, status: number, text: string): void {
  res.writeHead(status, { ...ISOLATION, 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' })
  res.end(text)
}

/** The add-on for the address the request names: our page there, the stand-in beside it, Showdown's
 * own client beside them when it runs, and Showdown's battle pages. */
function sendAddon(req: IncomingMessage, res: ServerResponse, options: LiveRoutesOptions): void {
  const host = plainHost(req.headers.host)
  if (host === undefined) {
    sendText(res, 400, 'live: open the add-on under the address of the page server')
    return
  }
  const name = host.replace(/:\d+$/, '')
  const { clientPort } = options
  const header = addonHeader({
    pageOrigin: `http://${host}`,
    practiceOrigin: `http://${name}:${String(options.standInPort)}`,
    ...(clientPort === undefined ? {} : { clientOrigin: `http://${name}:${String(clientPort)}` }),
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
  const { folder } = options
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

interface StandInOptions {
  /** Listen on every interface, for the user's devices; else loopback only. */
  host: boolean
  port: number
  /** The local Showdown server's port on 127.0.0.1. */
  showdownPort: number
  /** The built pages (LIVE_FOLDERS). */
  folder: string
  /** The sample teams the player picks from. */
  teams: readonly PackedTeam[]
  /** Hears the team the player took, by its place. */
  picked: (index: number) => void
}

/** Answers the player's pick of a team: its place among the teams, or 404. */
function pickTeam(res: ServerResponse, path: string, options: StandInOptions): void {
  const place = path.slice(PICKED_TEAM_PATH.length)
  const index = Number(place)
  const known = /^\d+$/.test(place) && index < options.teams.length
  if (known) options.picked(index)
  res.writeHead(known ? 204 : 404, { ...ISOLATION, 'Cache-Control': 'no-store' })
  res.end()
}

/** The stand-in's answer to one request. */
function standInAnswer(req: IncomingMessage, res: ServerResponse, options: StandInOptions): void {
  const path = decodedPath(req.url ?? '/')
  if (req.method === 'POST' && path?.startsWith(PICKED_TEAM_PATH) === true) {
    req.resume()
    pickTeam(res, path, options)
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...ISOLATION, Allow: 'GET, HEAD' })
    res.end()
    return
  }
  if (path !== PRACTICE_TEAMS_PATH) {
    sendFile(res, standInFile(path, options.folder), path ?? '')
    return
  }
  res.writeHead(200, {
    ...ISOLATION,
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(options.teams))
}

/** Starts the stand-in for Showdown's client; resolves once it listens. */
export function startStandIn(options: StandInOptions): Promise<Server> {
  const server = createServer((req, res) => {
    standInAnswer(req, res, options)
  })
  server.on('upgrade', pipeUpgrade(options.showdownPort))
  return listen(server, options.port, options.host)
}

interface LiveOptions {
  /** Let the stand-in listen on every interface; Showdown stays on loopback. */
  host: boolean
  ports?: LivePorts
  /** The random player's seed. */
  seed?: number
  /** Gets each line the Showdown server writes. */
  log?: (line: string) => void
  /** The built pages (LIVE_FOLDERS). */
  folder: string
  /** The built Gen 5 page; build/gen5/page/ by default. */
  gen5Folder?: string
}

export interface Live {
  /** For the page server (scripts/gen5-built.ts). */
  routes: LiveRoutes
  showdown: ShowdownServer
  opponent: LiveOpponent.Opponent
  standIn: Server
  /** Showdown's own client, when the ports name it and it is built. */
  client: Server | undefined
  /** Ends the player, the stand-in, Showdown's client and Showdown with every process it started. */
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

const RUNNER = { configFile: false as const, logLevel: 'silent' as const }

/** The sample teams, and the one the random player takes: another than the player took, the
 * second until the player picks. */
async function practiceTeams() {
  const { module } = await runnerImport<typeof LiveTeams>(LIVE_PATHS.teams, RUNNER)
  const teams = module.packedTeams()
  let taken = 0
  const foe = () => teams.find((_team, at) => at !== taken)?.team ?? 'null'
  const picked = (index: number) => {
    taken = index
  }
  return { teams, foe, picked }
}

/** Starts the random player through Vite's module runner: src/live/ imports without extensions. */
async function startPlayer(
  showdown: ShowdownServer,
  options: LiveOptions,
  port: number,
  team: () => string,
) {
  const { module } = await runnerImport<typeof LiveOpponent>(LIVE_PATHS.opponent, RUNNER)
  const seed = options.seed === undefined ? {} : { seed: options.seed }
  const opponent = module.startOpponent({ port, ...seed, signInKey: showdown.signInKey, team })
  await within(opponent.named, NAMED_MS, 'the random player got no name')
  return opponent
}

/** Ends a server and every connection it holds. */
function closeServer(server: Server | undefined): void {
  server?.closeAllConnections()
  server?.close()
}

/** Starts Showdown's own client when `ports` names its port (the e2e's ports do not) and its build
 * is there; else resolves to undefined, and `say` hears how to build it. */
export async function startLiveClient(
  ports: LivePorts,
  host: boolean,
  signInKey: KeyObject,
  say: (line: string) => void,
): Promise<Server | undefined> {
  if (ports.client === undefined) return undefined
  return startBuiltClient(
    {
      host,
      port: ports.client,
      showdownPort: ports.showdown,
      checkout: CLIENT_PATHS.client,
      serverCheckout: CLIENT_PATHS.server,
      sources: CLIENT_PATHS.sources,
      signInKey,
    },
    say,
  )
}

/** Starts live play beside the page server: Showdown, its random player, the stand-in and
 * Showdown's own client. */
export async function startLive(options: LiveOptions): Promise<Live> {
  await import('./live-guard.ts')
  const ports = options.ports ?? LIVE_PORTS
  const log = options.log === undefined ? {} : { log: options.log }
  const say = options.log ?? ((line: string) => process.stdout.write(`${line}\n`))
  const showdown = startShowdown({ port: ports.showdown, ...log })
  let opponent: LiveOpponent.Opponent | undefined
  let client: Server | undefined
  try {
    await showdown.ready
    client = await startLiveClient(ports, options.host, showdown.signInKey, say)
    const { teams, foe, picked } = await practiceTeams()
    opponent = await startPlayer(showdown, options, ports.showdown, foe)
    const { code } = await bundleAddon()
    const { folder } = options
    const gen5 = options.gen5Folder === undefined ? {} : { gen5Folder: options.gen5Folder }
    const clientPort =
      client === undefined || ports.client === undefined ? {} : { clientPort: ports.client }
    const built = { addonCode: code, builtAt: Date.now(), standInPort: ports.standIn }
    const routes = liveRoutes({ ...built, ...clientPort, folder, ...gen5 })
    const standIn = await startStandIn({
      host: options.host,
      port: ports.standIn,
      showdownPort: ports.showdown,
      folder,
      teams,
      picked,
    })
    const player = opponent
    const served = client
    const stop = async () => {
      player.stop()
      closeServer(standIn)
      closeServer(served)
      await showdown.stop()
    }
    return { routes, showdown, opponent, standIn, client, stop }
  } catch (error) {
    opponent?.stop()
    closeServer(client)
    await showdown.stop()
    throw error
  }
}
