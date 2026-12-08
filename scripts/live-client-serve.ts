// The server of Showdown's own client on the build machine (#185). It serves the client that
// scripts/live-client.ts fetched and built: the two index pages by Showdown's own rule (its
// .htaccess at the pin), the built files of the client's site, and the login stand-in
// (scripts/live-login.ts) at the local server's login address. Requests under /showdown/ go to the
// local Showdown server on loopback through the pipe (scripts/live-pipe.ts): the socket upgrades at
// Showdown's own socket paths, and SockJS's other requests through the proxy. A file answers only
// when its real path lies in the client's checkout, outside the server's copy, the packages and
// git, and its request path names no dot segment, no page of the caches and no PHP page. Nothing
// is isolated: the client needs it no more than Showdown sends it.
import type { KeyObject } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { isAbsolute, join, relative, sep } from 'node:path'

import { CLIENT_FILES, decodedPath, inFolder, sendFile } from './gen5-files.ts'
import { CLIENT_SERVER_ID } from './live-client-config.ts'
import { PLAY } from './live-client-edits.ts'
import { serveLogin } from './live-login.ts'
import { pipeUpgrade, proxyRequest } from './live-pipe.ts'

/** Where the client posts its login acts for the local server (scripts/live-client-config.ts). */
const LOGIN_PATH = `/~~${CLIENT_SERVER_ID}/action.php`
/** Where the client reaches Showdown: its socket and SockJS's requests. */
const SHOWDOWN_PREFIX = '/showdown/'

const PAGES = { old: 'index-old.html', new: 'index-new.html' } as const
/** Showdown's rule for its index pages (.htaccess at the pin): /oldclient opens the old client,
 * the cookie the new one at any room, these addresses the new one always, any room the old one. */
const OLD_ALWAYS = /^\/oldclient$/
const NEW_COOKIE = 'preactalpha=1'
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
  const file = inFolder(join(checkout, PLAY), inside)
  if (file === undefined) return undefined
  try {
    const real = realpathSync(file)
    return allowedReal(relative(checkout, real)) ? real : undefined
  } catch {
    return undefined
  }
}

export interface ClientServerOptions {
  /** Listen on every interface, for the user's devices; else loopback only. */
  host: boolean
  port: number
  /** The local Showdown server's port on 127.0.0.1. */
  showdownPort: number
  /** The client's checkout (CLIENT_PATHS.client in scripts/live-client.ts). */
  checkout: string
  /** The local server's key for a signed name (ShowdownServer.signInKey). */
  signInKey: KeyObject
}

type Handler = (req: IncomingMessage, res: ServerResponse) => void

/** The client's page or file for a GET or a HEAD. */
function sendClient(req: IncomingMessage, res: ServerResponse, checkout: string): void {
  const path = decodedPath(req.url ?? '/')
  if (path === undefined) {
    sendFile(res, undefined, req.url ?? '', CLIENT_FILES)
    return
  }
  const page = indexPageOf(path, req.headers.cookie)
  const file =
    page === undefined ? clientFileFor(path, checkout) : join(checkout, PLAY, 'caches', page)
  sendFile(res, file, path, CLIENT_FILES)
}

/** The client server's answer to one request. */
function clientAnswer(checkout: string, login: Handler, proxy: Handler): Handler {
  return (req, res) => {
    if ((req.url ?? '').startsWith(SHOWDOWN_PREFIX)) {
      proxy(req, res)
    } else if (decodedPath(req.url ?? '/') === LOGIN_PATH) {
      login(req, res)
    } else if (req.method === 'GET' || req.method === 'HEAD') {
      sendClient(req, res, checkout)
    } else {
      req.resume()
      res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    }
  }
}

/** Starts the client's server; resolves once it listens: on every interface with `host`, else on
 * loopback. Showdown stays on loopback. */
export function startClientServer(options: ClientServerOptions): Promise<Server> {
  const checkout = realpathSync(options.checkout)
  const answer = clientAnswer(
    checkout,
    serveLogin(options.signInKey),
    proxyRequest(options.showdownPort),
  )
  const server = createServer(answer)
  server.on('upgrade', pipeUpgrade(options.showdownPort))
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(options.port, options.host ? undefined : '127.0.0.1', () => {
      resolve(server)
    })
  })
}
