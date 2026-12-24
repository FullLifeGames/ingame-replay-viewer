// An https front for the runs and browser tests of live play over https (#248), never for a player:
// one TLS port before each plain one, on loopback alone. It stands in for the proxy of the build
// machine: it keeps `Host`, sets `X-Forwarded-Proto: https` in place of the visitor's own and passes
// upgrades on. openssl makes its certificate afresh at each start, for localhost and 127.0.0.1, into
// a folder under build/, so a browser or a request has to be told to trust it.
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, readFileSync } from 'node:fs'
import { type IncomingMessage, request, type ServerResponse } from 'node:http'
import { createServer, type Server } from 'node:https'
import { type AddressInfo, connect, type Socket } from 'node:net'
import { join } from 'node:path'
import type { Duplex } from 'node:stream'

import { REPO_DIR } from './rom-paths.ts'

const LOOPBACK = '127.0.0.1'
/** Where the certificate and its key go, out of the tracked tree. */
const PROXY_FOLDER = join(REPO_DIR, 'build', 'https-proxy')
const SCHEME_HEADER = 'x-forwarded-proto'
const NO_ANSWER = 'live: nothing answers behind the https proxy'

export function hasOpenssl(): boolean {
  try {
    execFileSync('openssl', ['version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

/** Makes a key and a certificate of one day in `folder` and reads them. */
function certificate(folder: string): { key: Buffer; cert: Buffer } {
  mkdirSync(folder, { recursive: true })
  const key = join(folder, 'key.pem')
  const cert = join(folder, 'cert.pem')
  const kind = ['-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1']
  const names = ['-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1']
  const files = ['-keyout', key, '-out', cert]
  execFileSync('openssl', ['req', '-x509', ...kind, ...names, ...files], { stdio: 'pipe' })
  return { key: readFileSync(key), cert: readFileSync(cert) }
}

/** The request's headers as the server behind gets them, as a raw list. */
function forwarded({ rawHeaders }: IncomingMessage): string[] {
  const headers: string[] = []
  for (let at = 0; at + 1 < rawHeaders.length; at += 2) {
    const name = rawHeaders[at] ?? ''
    if (name.toLowerCase() !== SCHEME_HEADER) headers.push(name, rawHeaders[at + 1] ?? '')
  }
  return [...headers, 'X-Forwarded-Proto', 'https']
}

function passRequest(target: number, req: IncomingMessage, res: ServerResponse): void {
  const options = { host: LOOPBACK, port: target, method: req.method, path: req.url }
  const upstream = request(
    { ...options, headers: forwarded(req), agent: false },
    (answer: IncomingMessage) => {
      res.writeHead(answer.statusCode ?? 502, answer.rawHeaders)
      answer.pipe(res)
    },
  )
  upstream.on('error', () => {
    if (res.headersSent) res.destroy()
    else res.writeHead(502, { 'Content-Type': 'text/plain' }).end(NO_ANSWER)
  })
  res.on('close', () => {
    if (!res.writableFinished) upstream.destroy()
  })
  req.pipe(upstream)
}

/** The head of an upgrade as the server behind gets it. */
function headOf(req: IncomingMessage): string {
  const headers = forwarded(req)
  const lines = [`${req.method ?? 'GET'} ${req.url ?? '/'} HTTP/${req.httpVersion}`]
  for (let at = 0; at + 1 < headers.length; at += 2) {
    lines.push(`${headers[at] ?? ''}: ${headers[at + 1] ?? ''}`)
  }
  return `${lines.join('\r\n')}\r\n\r\n`
}

/** Pipes an upgraded socket to the server behind; gives that side's socket. */
function passUpgrade(target: number, req: IncomingMessage, socket: Duplex, head: Buffer): Socket {
  const upstream = connect(target, LOOPBACK)
  let joined = false
  upstream.once('connect', () => {
    joined = true
    upstream.write(headOf(req))
    upstream.write(head)
    socket.pipe(upstream).pipe(socket)
  })
  upstream.on('error', () => {
    if (joined) socket.destroy()
    else socket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
  })
  upstream.on('close', () => {
    if (joined) socket.destroy()
  })
  socket.on('error', () => upstream.destroy())
  socket.on('close', () => upstream.destroy())
  return upstream
}

/** One TLS port (0 for any free one) before the plain port `target`. */
export interface Front {
  readonly port: number
  readonly target: number
}

/** An upgrade the proxy took: at which of its ports, under which `Host`, at which address. */
interface Upgrade {
  readonly port: number
  readonly host: string | undefined
  readonly url: string
}

export interface HttpsProxy {
  /** The ports it listens on and the addresses it binds them to, in the order of the fronts. */
  readonly ports: readonly number[]
  readonly addresses: readonly string[]
  readonly upgrades: readonly Upgrade[]
  /** Ends every port and every connection; a second call does nothing. */
  close(): Promise<void>
}

/** Keeps `socket` in `open` until it closes. */
function keep(open: Set<Duplex>, socket: Duplex): void {
  open.add(socket)
  socket.once('close', () => open.delete(socket))
}

interface Shared {
  readonly tls: { key: Buffer; cert: Buffer }
  readonly open: Set<Duplex>
  readonly upgrades: Upgrade[]
}

async function startFront({ port, target }: Front, { tls, open, upgrades }: Shared) {
  const server = createServer(tls, (req, res) => {
    passRequest(target, req, res)
  })
  server.on('connection', (socket) => {
    keep(open, socket)
  })
  server.on('upgrade', (req, socket, head) => {
    const own = (server.address() as AddressInfo).port
    upgrades.push({ port: own, host: req.headers.host, url: req.url ?? '' })
    keep(open, passUpgrade(target, req, socket, head))
  })
  server.listen(port, LOOPBACK)
  await once(server, 'listening')
  return server
}

async function closeAll(servers: readonly Server[], open: ReadonlySet<Duplex>): Promise<void> {
  const closed = servers
    .filter((server) => server.listening)
    .map((server) => new Promise((resolve) => server.close(resolve)))
  for (const socket of open) socket.destroy()
  await Promise.all(closed)
}

/** Starts one TLS port before each of `fronts`; a taken port leaves none behind. */
export async function startHttpsProxy(
  fronts: readonly Front[],
  folder = PROXY_FOLDER,
): Promise<HttpsProxy> {
  const shared: Shared = { tls: certificate(folder), open: new Set(), upgrades: [] }
  const servers: Server[] = []
  try {
    for (const front of fronts) servers.push(await startFront(front, shared))
  } catch (error) {
    await closeAll(servers, shared.open)
    throw error
  }
  const bound = servers.map((server) => server.address() as AddressInfo)
  return {
    ports: bound.map(({ port }) => port),
    addresses: bound.map(({ address }) => address),
    upgrades: shared.upgrades,
    close: () => closeAll(servers, shared.open),
  }
}
