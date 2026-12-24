// The page server's live routes (#178): they answer every path under /live/ and pass the rest.
// /live/addon.user.js is the add-on with a header for the address it was asked under; /live/ is the
// built Gen 5 page, /live/text.html the bare live page, and /live/assets/ the assets of both.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'

import { ADDON_SCRIPT, EMERALD_LIVE_PATH, LIVE_PAGE_PATH } from '../src/web/practice/live-names.ts'
import type { LiveRoutes } from './gen5-built.ts'
import { decodedPath, inFolder, ISOLATION, sendFile } from './gen5-files.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { addonHeader, type AddonAddress, plainHost, schemeOf } from './live-addon.ts'
import { EMERALD_PREFIX, type EmeraldFolders, emeraldFileFor } from './live-emerald-files.ts'

const LIVE_PREFIX = LIVE_PAGE_PATH
/** The bare live page beside the Gen 5 page, for the practice battle's e2e (D10). */
const BARE_PAGE = 'text.html'
export const ASSETS = 'assets/'
const ADDON_PATH = `${LIVE_PREFIX}${ADDON_SCRIPT}`

export interface LiveRoutesOptions {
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
  /** Emerald's built page and the outputs it fetches, when the server serves them (#194). */
  emerald?: EmeraldFolders
  /** The other addresses of this server (`--also`), each an origin such as https://name.example. */
  also?: readonly string[]
  /** Further addresses of Showdown's own client (`--also-client`), each an origin. */
  alsoClient?: readonly string[]
}

/** A plain-text answer, uncached. */
function sendText(res: ServerResponse, status: number, text: string): void {
  res.writeHead(status, { ...ISOLATION, 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' })
  res.end(text)
}

/** The stand-in and Showdown's client sit on ports of the same host as `origin`, in plain http. */
function addressOf(origin: string, options: LiveRoutesOptions): AddonAddress {
  const name = origin.replace(/^https?:\/\//, '').replace(/:\d+$/, '')
  const { clientPort } = options
  return {
    pageOrigin: origin,
    practiceOrigin: `http://${name}:${String(options.standInPort)}`,
    ...(clientPort === undefined ? {} : { clientOrigin: `http://${name}:${String(clientPort)}` }),
  }
}

/** The line before the bundle that names our live pages at each address, for their frame in
 * Showdown's battle room (`livePages` in src/web/addon/gm.ts): the Gen 5 page, and Emerald's when
 * the server serves it. */
function pagesLine(addresses: readonly AddonAddress[], emerald: boolean): string {
  const paths = emerald ? [LIVE_PREFIX, EMERALD_LIVE_PATH] : [LIVE_PREFIX]
  const pages = addresses.flatMap(({ pageOrigin }) => paths.map((path) => `${pageOrigin}${path}`))
  return `const irvPages = ${JSON.stringify([...new Set(pages)])};\n`
}

/** The add-on for the address the request names, and each address of `--also`: our page there, the
 * stand-in beside it, Showdown's own client beside them when it runs, its further addresses of
 * `--also-client`, and Showdown's battle pages. */
function sendAddon(req: IncomingMessage, res: ServerResponse, options: LiveRoutesOptions): void {
  const host = plainHost(req.headers.host)
  if (host === undefined) {
    sendText(res, 400, 'live: open the add-on under the address of the page server')
    return
  }
  const own = addressOf(`${schemeOf(req)}://${host}`, options)
  const also = (options.also ?? []).map((origin) => addressOf(origin, options))
  const header = addonHeader({
    ...own,
    also,
    clientOrigins: options.alsoClient ?? [],
    showdown: true,
    builtAt: options.builtAt,
  })
  res.writeHead(200, {
    ...ISOLATION,
    'Content-Type': 'text/javascript; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(
    `${header}${pagesLine([own, ...also], options.emerald !== undefined)}${options.addonCode}`,
  )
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
    if (path === EMERALD_PREFIX.slice(0, -1) && options.emerald !== undefined) {
      res.writeHead(301, { ...ISOLATION, Location: EMERALD_PREFIX, 'Cache-Control': 'no-store' })
      res.end()
      return true
    }
    if (path?.startsWith(LIVE_PREFIX) !== true) return false
    if (options.emerald !== undefined && path.startsWith(EMERALD_PREFIX)) {
      sendFile(res, emeraldFileFor(path, options.emerald), path)
    } else if (path === ADDON_PATH) sendAddon(req, res, options)
    else sendFile(res, livePageFile(path, folder, gen5Folder), path)
    return true
  }
}
