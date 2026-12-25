// Live play's start (#178). The page server (scripts/gen5-built.ts with --live) asks the live
// routes (scripts/live-serve-routes.ts) first; the stand-in server (scripts/live-serve-stand-in.ts)
// plays Showdown's client for the practice battle and reaches the local Showdown server, which
// listens on loopback alone. startLive starts Showdown, the random player and the stand-in, and
// loads the guard (scripts/live-guard.ts) into its own process first, so the process that serves
// them reaches no host off the machine either. With the client's port it starts Showdown's own
// client too (scripts/live-client-serve.ts), once it is built. The pages build into a folder of
// each user's own (LIVE_FOLDERS): the servers of gen5-serve.ts, the e2e and the run never share one.
import type { KeyObject } from 'node:crypto'
import type { Server } from 'node:http'
import { join } from 'node:path'

import { build, runnerImport } from 'vite'

import { BUILT_PORT, type LiveRoutes } from './gen5-built.ts'
import { bundleAddon } from './live-addon.ts'
import { CLIENT_PATHS } from './live-client.ts'
import { startBuiltClient } from './live-client-serve.ts'
import { teamLine } from './live-team-line.ts'
import type * as LiveOpponent from './live-opponent.ts'
import type { EmeraldFolders } from './live-emerald-files.ts'
import { liveRoutes } from './live-serve-routes.ts'
import { startStandIn } from './live-serve-stand-in.ts'
import { startShowdown, type ShowdownServer } from './live-server.ts'
import type * as LiveTeams from './live-teams.ts'
import { REPO_DIR } from './rom-paths.ts'

/** The ports of live play; without `client` it starts no server of Showdown's own client. */
interface LivePorts {
  page: number
  standIn: number
  showdown: number
  client?: number
  /** The client's second address, for the friend's window on one PC (#247). */
  friend?: number
}

/** The page server, the stand-in for Showdown's client, the local Showdown server and Showdown's
 * own client at both of its addresses (scripts/live-client-serve.ts). */
export const LIVE_PORTS = {
  page: BUILT_PORT,
  standIn: 5185,
  showdown: 5190,
  client: 5189,
  friend: 5188,
}

const LIVE_PATHS = {
  pages: join(REPO_DIR, 'src', 'web', 'practice'),
  opponent: join(import.meta.dirname, 'live-opponent.ts'),
  teams: join(import.meta.dirname, 'live-teams.ts'),
}

/** The built live pages of each user: gen5-serve.ts --live, the practice e2e, a run in Black 2 and
 * one in Emerald. */
export const LIVE_FOLDERS = {
  serve: join(REPO_DIR, 'build', 'live'),
  e2e: join(REPO_DIR, 'build', 'live-e2e'),
  run: join(REPO_DIR, 'build', 'live-run'),
  emeraldRun: join(REPO_DIR, 'build', 'live-emerald-run'),
}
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
  /** Emerald's built page and outputs, when the server serves Emerald (#194). */
  emerald?: EmeraldFolders
  /** The other addresses of this server, as origins (`--also`). */
  also?: readonly string[]
  /** Further addresses of Showdown's own client, as origins (`--also-client`). */
  alsoClient?: readonly string[]
  /** The number of the first battle room (scripts/live-server.ts, not on the default port). */
  firstBattle?: number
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

/** The sample teams, what the stand-in offers, and the team the random player takes into a challenge of a format: another of
 * the format than the player took, the format's second until the player picks. */
async function practiceTeams() {
  const { module } = await runnerImport<typeof LiveTeams>(LIVE_PATHS.teams, RUNNER)
  const teams = module.packedTeams()
  const offered = module.offeredTeams()
  let taken: number | undefined
  const foe = (format: string) => module.foeTeam(teams, format, taken)?.team
  const picked = (index: number) => {
    taken = index
  }
  return { teams, offered, foe, picked }
}

/** Starts the random player through Vite's module runner: src/live/ imports without extensions. */
async function startPlayer(
  showdown: ShowdownServer,
  options: LiveOptions,
  port: number,
  team: (format: string) => string | undefined,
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

/** The two windows of one PC, when `ports` names the friend's port: the sample teams for both and
 * the page server's port for the add-on. */
function twoWindows(
  { friend, page }: LivePorts,
  { teams, also = [], emerald = false }: LiveClientOptions,
) {
  if (friend === undefined) return {}
  const teamLines = teams.map(teamLine)
  return { start: { friendPort: friend, pagePort: page, teamLines, also, emerald } }
}

interface LiveClientOptions {
  host: boolean
  signInKey: KeyObject
  /** The sample teams a new window gets. */
  teams: readonly LiveTeams.PackedTeam[]
  /** The page server's further addresses, for the start page's add-on link. */
  also?: readonly string[] | undefined
  /** The page server serves Emerald's page too, which the start page then names. */
  emerald?: boolean
}

/** Starts Showdown's own client when `ports` names its port (the stand-in's runs do not) and its
 * build is there; else resolves to undefined, and `say` hears how to build it. */
export async function startLiveClient(
  ports: LivePorts,
  options: LiveClientOptions,
  say: (line: string) => void,
): Promise<Server | undefined> {
  if (ports.client === undefined) return undefined
  const { host, signInKey } = options
  return startBuiltClient(
    {
      host,
      port: ports.client,
      showdownPort: ports.showdown,
      checkout: CLIENT_PATHS.client,
      serverCheckout: CLIENT_PATHS.server,
      sources: CLIENT_PATHS.sources,
      signInKey,
      ...twoWindows(ports, options),
    },
    say,
  )
}

/** What the routes take of the options beside the folders: Emerald's page and the other addresses. */
function addresses({ emerald, also, alsoClient }: LiveOptions) {
  return {
    ...(emerald === undefined ? {} : { emerald }),
    ...(also === undefined ? {} : { also }),
    ...(alsoClient === undefined ? {} : { alsoClient }),
  }
}

/** Starts live play beside the page server: Showdown, its random player, the stand-in and
 * Showdown's own client. */
export async function startLive(options: LiveOptions): Promise<Live> {
  await import('./live-guard.ts')
  const ports = options.ports ?? LIVE_PORTS
  const log = options.log === undefined ? {} : { log: options.log }
  const say = options.log ?? ((line: string) => process.stdout.write(`${line}\n`))
  const first = options.firstBattle === undefined ? {} : { firstBattle: options.firstBattle }
  const showdown = startShowdown({ port: ports.showdown, ...log, ...first })
  let opponent: LiveOpponent.Opponent | undefined
  let client: Server | undefined
  try {
    await showdown.ready
    const { teams, offered, foe, picked } = await practiceTeams()
    const { host, also } = options
    const emerald = options.emerald !== undefined
    const clientOptions = { host, signInKey: showdown.signInKey, teams, also, emerald }
    client = await startLiveClient(ports, clientOptions, say)
    opponent = await startPlayer(showdown, options, ports.showdown, foe)
    const { code } = await bundleAddon()
    const { folder } = options
    const gen5 = options.gen5Folder === undefined ? {} : { gen5Folder: options.gen5Folder }
    const clientPort =
      client === undefined || ports.client === undefined ? {} : { clientPort: ports.client }
    const built = { addonCode: code, builtAt: Date.now(), standInPort: ports.standIn }
    const routes = liveRoutes({ ...built, ...clientPort, folder, ...gen5, ...addresses(options) })
    const standIn = await startStandIn({
      host: options.host,
      port: ports.standIn,
      showdownPort: ports.showdown,
      folder,
      teams: offered,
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
