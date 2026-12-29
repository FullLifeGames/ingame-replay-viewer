// The servers behind the specs of the battle room in Showdown's own client and behind the run with
// the real game (#247): Showdown, its client at both windows' addresses, and the page server with the
// built Gen 5 page. Plain Node loads this module too (scripts/gen5-room-run.ts), so nothing here
// imports the sample teams.
import { existsSync } from 'node:fs'
import { request, type Server } from 'node:http'
import { join } from 'node:path'

import type { BrowserContext } from '@playwright/test'
import { build } from 'vite'

import { startBuiltServer, writeUnpackerScript } from '../scripts/gen5-built.ts'
import { placeOwnCore } from '../scripts/gen5-own-core.ts'
import { GEN5_PATHS } from '../scripts/gen5-paths.ts'
import { prepareEmerald } from '../scripts/live-emerald-build.ts'
import { emeraldFolders } from '../scripts/live-emerald-files.ts'
import { buildLivePages, type Live, LIVE_FOLDERS, startLive } from '../scripts/live-serve.ts'
import { OWN_CORE_PATH } from '../src/gen5/unpacker.ts'
import { ADDON_SCRIPT, LIVE_PAGE_PATH } from '../src/web/practice/live-names.ts'
import { ROOM_QUERY } from '../src/web/live/room-port.ts'

export const PORTS = { page: 5186, standIn: 5187, showdown: 5191, client: 5192, friend: 5193 }
const HOST = '127.0.0.1'
const pageAt = (host: string) => `http://${host}:${String(PORTS.page)}`
export const PAGE = pageAt(HOST)

/** The address the add-on gives the frame of our page at `page`; `path` is the game's page. */
export const framePage = (page: string, path = LIVE_PAGE_PATH) => `${page}${path}?${ROOM_QUERY}`
export const FRAME_PAGE = framePage(PAGE)

export interface RoomStack {
  readonly live: Live
  readonly pages: Server
  /** The page server's origin. */
  readonly page: string
  /** The add-on as the page server hands it out there. */
  readonly script: string
  /** The Gen 5 page holds our own core. */
  readonly ownCore: boolean
}

interface StackOptions {
  /** Where the pages build (LIVE_FOLDERS). */
  readonly folder?: string
  /** The name of this machine in our page's address; the browser has to resolve it. */
  readonly host?: string
  /** Further addresses of the page server and of Showdown's client, as `--also` and
   * `--also-client` name them: the https addresses of a proxy (#248). */
  readonly also?: readonly string[]
  readonly alsoClient?: readonly string[]
  /** Serve Emerald's page too, built from its outputs in build/ (#248). */
  readonly emerald?: boolean
}

/** The add-on under our page's address at `host`, asked for on loopback. */
function servedAddon(host: string): Promise<string> {
  const headers = { Host: new URL(pageAt(host)).host }
  const path = `${LIVE_PAGE_PATH}${ADDON_SCRIPT}`
  return new Promise((resolve, reject) => {
    request({ host: HOST, port: PORTS.page, path, headers }, (answer) => {
      const parts: Buffer[] = []
      answer.on('data', (part: Buffer) => parts.push(part))
      answer.on('error', reject)
      answer.on('end', () => {
        const text = Buffer.concat(parts).toString('utf8')
        if (answer.statusCode === 200) resolve(text)
        else reject(new Error(`no add-on from the page server: ${text}`))
      })
    })
      .on('error', reject)
      .end()
  })
}

/** Emerald's page for the pages of `folder`, built; none unless the stack serves it. */
async function emeraldPage(folder: string, wanted: boolean) {
  if (!wanted) return {}
  const emerald = emeraldFolders(folder)
  const say = (line: string) => process.stdout.write(`${line}\n`)
  if (!(await prepareEmerald(emerald, say))) throw new Error('Emerald’s page is not served')
  return { emerald }
}

/** Builds the pages and starts Showdown, its own client and the page server. */
export async function startRoomStack({
  folder = LIVE_FOLDERS.e2e,
  host = HOST,
  also = [],
  alsoClient = [],
  emerald = false,
}: StackOptions = {}): Promise<RoomStack> {
  const built = `${folder}-gen5`
  await build({
    configFile: false,
    root: GEN5_PATHS.page,
    cacheDir: `${built}-vite-cache`,
    logLevel: 'warn',
    build: { outDir: built, emptyOutDir: true },
  })
  await writeUnpackerScript(built)
  placeOwnCore(built)
  await buildLivePages(folder)
  const addresses = { also, alsoClient }
  const served = { host: false, ports: PORTS, seed: 5, folder, gen5Folder: built, ...addresses }
  const live = await startLive({ ...served, ...(await emeraldPage(folder, emerald)) })
  const options = { host: false, port: PORTS.page }
  const pages = await startBuiltServer(options, { ...GEN5_PATHS, built }, live.routes)
  const ownCore = existsSync(join(built, OWN_CORE_PATH))
  return { live, pages, page: pageAt(host), script: await servedAddon(host), ownCore }
}

export async function stopRoomStack({ live, pages }: Pick<RoomStack, 'live' | 'pages'>) {
  pages.closeAllConnections()
  await new Promise((resolve) => pages.close(resolve))
  await live.stop()
}

/** Counts how often the frame loads our page at `address`; gives the count so far. */
export function countLoads(context: BrowserContext, address: string): () => number {
  let loads = 0
  context.on('request', (request) => {
    if (request.isNavigationRequest() && request.url() === address) loads += 1
  })
  return () => loads
}
