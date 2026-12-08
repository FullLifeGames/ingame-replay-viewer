// The pipe of live play (#178): our servers (the stand-in in scripts/live-serve.ts, Showdown's
// client in scripts/live-client-serve.ts) pass the battle's websocket to the local Showdown server
// (scripts/live-server.ts), which listens on loopback alone. Only a socket at one of Showdown's own
// socket paths goes on, to 127.0.0.1 and nowhere else; any other upgrade is closed. The client's
// other requests to Showdown (SockJS's info and its fallbacks) go the same way through the proxy.
// Showdown sees each request as one from loopback: the Host names its own address, and no header
// says where the request came from before. Both servers listen by one rule: on every interface for
// the user's devices when asked, else on loopback alone.
import { request } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { connect } from 'node:net'
import type { Duplex } from 'node:stream'

/** Headers that say where a request came from; the pipe passes none of them on. */
const DROPPED = new Set(['host', 'x-forwarded-for', 'x-real-ip', 'forwarded'])

/** The paths Showdown upgrades to a socket (server/sockets.ts at the pin): its own, and SockJS's
 * with a server and a session of the client's choosing. */
const SHOWDOWN_SOCKETS = /^\/showdown(?:\/[^/.]+\/[^/.]+)?\/websocket\/?$/

/** Whether Showdown takes a socket at this request address; its query plays no part. */
export const isShowdownSocket = (url: string): boolean =>
  SHOWDOWN_SOCKETS.test(url.split('?', 1)[0] ?? '')

/** The request's headers as Showdown on 127.0.0.1:`port` gets them, as a raw list. */
function headersFor(req: IncomingMessage, port: number): string[] {
  const headers = ['Host', `127.0.0.1:${String(port)}`]
  const raw = req.rawHeaders
  for (let at = 0; at + 1 < raw.length; at += 2) {
    const name = raw[at] ?? ''
    if (!DROPPED.has(name.toLowerCase())) headers.push(name, raw[at + 1] ?? '')
  }
  return headers
}

/** The request's head as Showdown on 127.0.0.1:`port` gets it. */
function headFor(req: IncomingMessage, port: number): string {
  const lines = [`${req.method ?? 'GET'} ${req.url ?? '/'} HTTP/${req.httpVersion}`]
  const headers = headersFor(req, port)
  for (let at = 0; at + 1 < headers.length; at += 2) {
    lines.push(`${headers[at] ?? ''}: ${headers[at + 1] ?? ''}`)
  }
  return `${lines.join('\r\n')}\r\n\r\n`
}

/** An `upgrade` handler that pipes Showdown's socket to 127.0.0.1:`port` and closes the rest. */
export function pipeUpgrade(
  port: number,
): (req: IncomingMessage, socket: Duplex, head: Buffer) => void {
  return (req, socket, head) => {
    if (!isShowdownSocket(req.url ?? '')) {
      socket.destroy()
      return
    }
    const upstream = connect(port, '127.0.0.1')
    upstream.on('error', () => socket.destroy())
    socket.on('error', () => upstream.destroy())
    upstream.on('close', () => socket.destroy())
    socket.on('close', () => upstream.destroy())
    upstream.write(headFor(req, port))
    upstream.write(head)
    socket.pipe(upstream).pipe(socket)
  }
}

/** A request handler that passes the request to Showdown on 127.0.0.1:`port` and its answer back;
 * a 502 when Showdown does not answer. */
export function proxyRequest(port: number): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    const upstream = request(
      {
        host: '127.0.0.1',
        port,
        method: req.method,
        path: req.url,
        headers: headersFor(req, port),
      },
      (answer) => {
        res.writeHead(answer.statusCode ?? 502, answer.rawHeaders)
        answer.pipe(res)
      },
    )
    upstream.on('error', () => {
      if (res.headersSent) res.destroy()
      else res.writeHead(502, { 'Content-Type': 'text/plain' }).end('live: Showdown did not answer')
    })
    res.on('close', () => {
      if (!res.writableFinished) upstream.destroy()
    })
    req.pipe(upstream)
  }
}

/** Resolves once `server` listens on `port`: on every interface with `host`, else on loopback. */
export function listen(server: Server, port: number, host: boolean): Promise<Server> {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host ? undefined : '127.0.0.1', () => {
      resolve(server)
    })
  })
}
