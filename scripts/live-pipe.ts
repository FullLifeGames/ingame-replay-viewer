// The pipe of live play (#178): our stand-in server (scripts/live-serve.ts) passes the battle's
// websocket to the local Showdown server (scripts/live-server.ts), which listens on loopback alone.
// Only the socket at Showdown's own path goes on, to 127.0.0.1 and nowhere else; any other upgrade
// is closed. Showdown sees the request as one from loopback: the Host names its own address, and
// no header says where the request came from before.
import type { IncomingMessage } from 'node:http'
import { connect } from 'node:net'
import type { Duplex } from 'node:stream'

/** The path where the server takes a plain websocket (server/sockets.ts at the pin). */
const SHOWDOWN_SOCKET = '/showdown/websocket'

/** Headers that say where a request came from; the pipe passes none of them on. */
const DROPPED = new Set(['host', 'x-forwarded-for', 'x-real-ip', 'forwarded'])

/** The request's head as Showdown on 127.0.0.1:`port` gets it. */
function headFor(req: IncomingMessage, port: number): string {
  const lines = [`${req.method ?? 'GET'} ${req.url ?? '/'} HTTP/${req.httpVersion}`]
  lines.push(`Host: 127.0.0.1:${String(port)}`)
  const raw = req.rawHeaders
  for (let at = 0; at + 1 < raw.length; at += 2) {
    const name = raw[at] ?? ''
    if (!DROPPED.has(name.toLowerCase())) lines.push(`${name}: ${raw[at + 1] ?? ''}`)
  }
  return `${lines.join('\r\n')}\r\n\r\n`
}

/** An `upgrade` handler that pipes Showdown's socket to 127.0.0.1:`port` and closes the rest. */
export function pipeUpgrade(
  port: number,
): (req: IncomingMessage, socket: Duplex, head: Buffer) => void {
  return (req, socket, head) => {
    const path = (req.url ?? '').split('?')[0]
    if (path !== SHOWDOWN_SOCKET) {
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
