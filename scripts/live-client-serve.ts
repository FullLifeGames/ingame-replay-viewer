// The server of Showdown's own client on the build machine (#185). It serves the client that
// scripts/live-client.ts fetched and built: the two index pages by Showdown's own rule (its
// .htaccess at the pin), the built files of the client's site, and the login stand-in
// (scripts/live-login.ts) at the local server's login address. Requests under /showdown/ go to the
// local Showdown server on loopback through the pipe (scripts/live-pipe.ts): the socket upgrades at
// Showdown's own socket paths, and SockJS's other requests through the proxy. A file answers only
// when its real path lies in the client's checkout, outside the server's copy, the packages and
// git, and its request path names no dot segment, no page of the caches and no PHP page. The
// licences page (scripts/live-client-licences.ts) is built once when the server starts, with the
// viewer's commit read then, and answers at /licences.html; /source/ answers the two archives it
// offers and no other name. With `start` it is two addresses on two ports (#247): the second is
// the friend's window, with a name cookie of its own, and /start on the first opens both
// (scripts/live-start.ts). Nothing is isolated: the client needs it no more than Showdown sends
// it. Live play starts it only when the checkout holds the whole build.
import type { KeyObject } from 'node:crypto'
import { existsSync, realpathSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { isAbsolute, join, relative, sep } from 'node:path'

import {
  CLIENT_FILES,
  decodedPath,
  pathInFolder,
  LICENCES_PAGE,
  sendFile,
  SOURCE_PREFIX,
} from './gen5-files.ts'
import type { RepoGit } from './gen5-licences-read.ts'
import { archiveName } from './gen5-manifest.ts'
import { CLIENT_SERVER_ID, NEW_CLIENT_COOKIE } from './live-client-config.ts'
import { PLAY } from './live-client-edits.ts'
import { clientLicencesHtml } from './live-client-licences.ts'
import { CLIENT_ARCHIVES, readClientLicences } from './live-client-licences-read.ts'
import { CLIENT_OUTPUTS } from './live-client-outputs.ts'
import { NAME_COOKIES, serveLogin } from './live-login.ts'
import { schemeOf } from './live-addon.ts'
import { listen, pipeUpgrade, proxyRequest } from './live-pipe.ts'
import { answerStart, type Seat, type StartConfig } from './live-start.ts'

/** Where the client posts its login acts for the local server (scripts/live-client-config.ts). */
const LOGIN_PATH = `/~~${CLIENT_SERVER_ID}/action.php`
/** Where the client reaches Showdown: its socket and SockJS's requests. */
const SHOWDOWN_PREFIX = '/showdown/'

const PAGES = { old: 'index-old.html', new: 'index-new.html' } as const
/** Showdown's rule for its index pages (.htaccess at the pin): /oldclient opens the old client,
 * the cookie the new one at any room, these addresses the new one always, any room the old one. */
const OLD_ALWAYS = /^\/oldclient$/
const NEW_COOKIE = `${NEW_CLIENT_COOKIE.name}=${NEW_CLIENT_COOKIE.value}`
const NEW_ALWAYS =
  /^\/(?:newclient|preactalpha|preactbeta|beta|dev|development|login|users|(?:dm|challenge|user|viewuser|ladder)-[a-z0-9-]*)$/
const ROOM = /^\/(?:|[A-Za-z0-9][A-Za-z0-9-]*)$/

/** The index page Showdown answers at `path` with this cookie; undefined for a path no page has. */
function indexPageOf(path: string, cookie = ''): string | undefined {
  if (OLD_ALWAYS.test(path)) return PAGES.old
  if (ROOM.test(path) && cookie.includes(NEW_COOKIE)) return PAGES.new
  if (NEW_ALWAYS.test(path)) return PAGES.new
  return ROOM.test(path) ? PAGES.old : undefined
}

/** Whether a request path inside the site may name a file: no dot segment, no page of the caches,
 * no PHP page. */
const allowedPath = (inside: string): boolean =>
  !inside.split('/').some((segment) => segment.startsWith('.')) &&
  !inside.startsWith('caches/') &&
  !inside.endsWith('.php')

/** Whether a real path, relative to the checkout, lies in it and outside the server's copy, the
 * packages and git. */
function allowedReal(inside: string): boolean {
  if (inside === '' || isAbsolute(inside) || inside.split(sep)[0] === '..') return false
  const parts = inside.split(sep)
  if (parts.includes('node_modules') || parts.includes('.git')) return false
  return !(parts[0] === 'caches' && parts[1] === 'pokemon-showdown')
}

/** The real file for a request path of the site, by the path rules; undefined for one they refuse
 * or one that does not exist. `checkout` is a real path. */
function clientFileFor(path: string, checkout: string): string | undefined {
  const inside = path.replace(/^\/+/, '')
  if (inside === '' || !allowedPath(inside)) return undefined
  const file = pathInFolder(join(checkout, PLAY), inside)
  if (file === undefined) return undefined
  try {
    const real = realpathSync(file)
    return allowedReal(relative(checkout, real)) ? real : undefined
  } catch {
    return undefined
  }
}

/** The archive in `sources` for `/source/<archive>` with the name of one of CLIENT_ARCHIVES;
 * undefined for any other path. */
function archiveFor(path: string, sources: string): string | undefined {
  if (!path.startsWith(SOURCE_PREFIX)) return undefined
  const name = path.slice(SOURCE_PREFIX.length)
  return CLIENT_ARCHIVES.some((source) => archiveName(source) === name)
    ? join(sources, name)
    : undefined
}

export interface ClientServerOptions {
  /** Listen on every interface, for the user's devices; else loopback only. */
  host: boolean
  port: number
  /** The local Showdown server's port on 127.0.0.1. */
  showdownPort: number
  /** The client's checkout (CLIENT_PATHS.client in scripts/live-client.ts). */
  checkout: string
  /** The server's checkout, for its LICENSE (CLIENT_PATHS.server). */
  serverCheckout: string
  /** The two source archives (CLIENT_PATHS.sources). */
  sources: string
  /** The local server's key for a signed name (ShowdownServer.signInKey). */
  signInKey: KeyObject
  /** Reads the viewer's commit for the licences page; git in the viewer's repository by default. */
  git?: RepoGit
  /** The two windows of one PC: the friend's port, and what the start page needs. */
  start?: Omit<StartConfig, 'seat'>
}

/** What the client server answers from: the checkout's real path, the archives, the licences page
 * and the start's pages of this address. */
interface Served {
  checkout: string
  sources: string
  licences: string
  start?: StartConfig | undefined
}

type Handler = (req: IncomingMessage, res: ServerResponse) => void

/** Sends the licences page, uncached. */
function sendLicences(res: ServerResponse, html: string): void {
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': String(Buffer.byteLength(html)),
    'Cache-Control': 'no-store',
  })
  res.end(html)
}

/** The file for a decoded path: an archive under /source/, else an index page by Showdown's rule,
 * else a built file of the site. */
function fileFor(path: string, cookie: string | undefined, served: Served): string | undefined {
  if (path.startsWith(SOURCE_PREFIX)) return archiveFor(path, served.sources)
  const page = indexPageOf(path, cookie)
  return page === undefined
    ? clientFileFor(path, served.checkout)
    : join(served.checkout, PLAY, 'caches', page)
}

/** Sends what the start page's paths answer (scripts/live-start.ts); false for any other path. */
function sendStart(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  start: StartConfig | undefined,
): boolean {
  const { host, cookie } = req.headers
  const asked = { path, host, cookie, scheme: schemeOf(req) }
  const answer = start === undefined ? undefined : answerStart(asked, start)
  if (answer === undefined) return false
  res.writeHead(answer.status, answer.headers).end(answer.body)
  return true
}

/** The client's page or file, the licences page, an archive or a page of the start for a GET or a
 * HEAD. */
function sendClient(req: IncomingMessage, res: ServerResponse, served: Served): void {
  const path = decodedPath(req.url ?? '/')
  if (path !== undefined && sendStart(req, res, path, served.start)) return
  if (path === undefined) {
    sendFile(res, undefined, req.url ?? '', CLIENT_FILES)
  } else if (path === `/${LICENCES_PAGE}`) {
    sendLicences(res, served.licences)
  } else {
    sendFile(res, fileFor(path, req.headers.cookie, served), path, CLIENT_FILES)
  }
}

/** The client server's answer to one request. */
function clientAnswer(served: Served, login: Handler, proxy: Handler): Handler {
  return (req, res) => {
    if ((req.url ?? '').startsWith(SHOWDOWN_PREFIX)) {
      proxy(req, res)
    } else if (decodedPath(req.url ?? '/') === LOGIN_PATH) {
      login(req, res)
    } else if (req.method === 'GET' || req.method === 'HEAD') {
      sendClient(req, res, served)
    } else {
      req.resume()
      res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    }
  }
}

/** One address of the client: the server of `seat`, with that seat's name cookie. */
function clientServer(options: ClientServerOptions, served: Served, seat: Seat): Server {
  const start = options.start === undefined ? undefined : { ...options.start, seat }
  const login = serveLogin(options.signInKey, NAME_COOKIES[seat])
  const proxy = proxyRequest(options.showdownPort)
  const server = createServer(clientAnswer({ ...served, start }, login, proxy))
  server.on('upgrade', pipeUpgrade(options.showdownPort))
  return server
}

/** Ends a server and every connection it holds. */
function closeServer(server: Server): void {
  server.closeAllConnections()
  server.close()
}

/** Starts the second address first, so a taken port leaves neither behind, and ties its end to the
 * first one's. */
async function startBoth(options: ClientServerOptions, served: Served): Promise<Server> {
  const friendPort = options.start?.friendPort ?? 0
  const friend = await listen(clientServer(options, served, 'friend'), friendPort, options.host)
  const own = clientServer(options, served, 'own')
  own.once('close', () => {
    closeServer(friend)
  })
  try {
    return await listen(own, options.port, options.host)
  } catch (error) {
    closeServer(friend)
    throw error
  }
}

/** Starts the client's server; resolves once it listens: on every interface with `host`, else on
 * loopback. Showdown stays on loopback. With `start` the friend's address listens too, and it ends
 * when this one does. Builds the licences page first and throws when one of its inputs is missing. */
export async function startClientServer(options: ClientServerOptions): Promise<Server> {
  const checkout = realpathSync(options.checkout)
  const { sources, serverCheckout } = options
  const input = readClientLicences({ checkout, serverCheckout, sources }, options.git)
  const served = { checkout, sources, licences: clientLicencesHtml(input) }
  if (options.start !== undefined) return startBoth(options, served)
  return listen(clientServer(options, served, 'own'), options.port, options.host)
}

/** What live play says when the client's checkout lacks an output of the build. */
const NOT_BUILT =
  "live-client: Showdown's client is not built: run node scripts/live-client.ts --fetch"

/** Starts the client's server when its checkout holds every output of the build
 * (scripts/live-client-outputs.ts); else says how to build it and resolves to undefined. */
export async function startBuiltClient(
  options: ClientServerOptions,
  say: (line: string) => void,
): Promise<Server | undefined> {
  if (CLIENT_OUTPUTS.every((file) => existsSync(join(options.checkout, file)))) {
    return startClientServer(options)
  }
  say(NOT_BUILT)
  return undefined
}
