// The https proxy of the runs over https (#248, live-https-proxy.ts), before a server of the spec's
// own: what it passes on, what it adds, its answer for a dead target and what its end closes. The
// spec trusts the proxy's own certificate and nothing else, so it checks the certificate's names too.
import { X509Certificate } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import { request } from 'node:https'
import type { AddressInfo, Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Duplex } from 'node:stream'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { hasOpenssl, type HttpsProxy, startHttpsProxy } from './live-https-proxy.ts'

const missing = !hasOpenssl()

it.runIf(Boolean(process.env.CI))('finds openssl under CI', () => {
  expect(missing).toBe(false)
})

/** What the server behind the proxy saw of a request. */
interface Seen {
  method: string | undefined
  url: string | undefined
  headers: IncomingMessage['headers']
  body: string
}

/** The sockets the server behind the proxy upgraded. */
const upgraded: Duplex[] = []

/** Answers a request with 418 and what it saw; answers an upgrade and then echoes its bytes. */
function target(): Server {
  const server = createServer((req, res) => {
    const parts: Buffer[] = []
    req.on('data', (part: Buffer) => parts.push(part))
    req.on('end', () => {
      const { method, url, headers } = req
      const seen: Seen = { method, url, headers, body: Buffer.concat(parts).toString() }
      res.writeHead(418, { 'X-Own': 'kept' }).end(JSON.stringify(seen))
    })
  })
  server.on('upgrade', (req, socket) => {
    upgraded.push(socket)
    const { host } = req.headers
    const scheme = String(req.headers['x-forwarded-proto'])
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: echo\r\nConnection: Upgrade\r\n\r\n')
    socket.write(`${String(req.url)} ${String(host)} ${scheme};`)
    socket.pipe(socket)
  })
  return server
}

const listening = async (server: Server): Promise<number> => {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return (server.address() as AddressInfo).port
}

describe.skipIf(missing)('the https proxy (no openssl on this machine when skipped)', () => {
  const folder = mkdtempSync(join(tmpdir(), 'irv-https-proxy-'))
  const server = target()
  let proxy: HttpsProxy
  let ca: Buffer
  let live: number
  let dead: number

  beforeAll(async () => {
    const gone = createServer()
    const unused = await listening(gone)
    gone.close()
    proxy = await startHttpsProxy(
      [
        { port: 0, target: await listening(server) },
        { port: 0, target: unused },
      ],
      folder,
    )
    ca = readFileSync(join(folder, 'cert.pem'))
    ;[live, dead] = proxy.ports as [number, number]
  })

  afterAll(async () => {
    await proxy.close()
    server.closeAllConnections()
    server.close()
    rmSync(folder, { recursive: true, force: true })
  })

  /** The proxy at `port`, its certificate checked for a name it holds: a `Host` of ours is not one. */
  const trusted = (port: number) => ({ host: '127.0.0.1', port, ca, servername: 'localhost' })

  const ask = (port: number, headers: Record<string, string> = {}, body = '') =>
    new Promise<{ status: number | undefined; own: unknown; text: string }>((resolve, reject) => {
      const options = { ...trusted(port), method: 'POST', path: '/a?b=1', headers }
      request({ ...options, agent: false }, (answer) => {
        const parts: Buffer[] = []
        answer.on('data', (part: Buffer) => parts.push(part))
        answer.on('end', () => {
          const text = Buffer.concat(parts).toString()
          resolve({ status: answer.statusCode, own: answer.headers['x-own'], text })
        })
      })
        .on('error', reject)
        .end(body)
    })

  /** Upgrades at `port`; gives the socket and its first words. */
  const upgrade = (port: number) =>
    new Promise<{ socket: Socket; first: string }>((resolve, reject) => {
      const headers = { Host: 'name.example:8450', Connection: 'Upgrade', Upgrade: 'echo' }
      const asked = request({ ...trusted(port), path: '/showdown/websocket', headers })
      asked.on('upgrade', (_answer, socket, head) => {
        const give = (data: Buffer) => {
          resolve({ socket, first: data.toString() })
        }
        if (head.length > 0) give(head)
        else socket.once('data', give)
      })
      asked.on('response', (answer) => {
        reject(new Error(`no upgrade: ${String(answer.statusCode)}`))
      })
      asked.on('error', reject).end()
    })

  it('makes a certificate for localhost and 127.0.0.1 and listens on loopback alone', () => {
    const { subjectAltName } = new X509Certificate(ca)
    expect(subjectAltName).toBe('DNS:localhost, IP Address:127.0.0.1')
    expect(proxy.addresses).toEqual(['127.0.0.1', '127.0.0.1'])
  })

  it('keeps Host, sets X-Forwarded-Proto and passes body and status through', async () => {
    const headers = { Host: 'name.example:8450', 'X-Forwarded-Proto': 'http', 'X-Kept': '1' }
    const answer = await ask(live, headers, 'a body')
    expect(answer).toMatchObject({ status: 418, own: 'kept' })
    const seen = JSON.parse(answer.text) as Seen
    expect(seen).toMatchObject({ method: 'POST', url: '/a?b=1', body: 'a body' })
    expect(seen.headers).toMatchObject({
      host: 'name.example:8450',
      'x-forwarded-proto': 'https',
      'x-kept': '1',
    })
  })

  it('passes an upgrade on in both directions and lists it', async () => {
    const { socket, first } = await upgrade(live)
    expect(first).toBe('/showdown/websocket name.example:8450 https;')
    socket.write('ping')
    const [back] = (await once(socket, 'data')) as [Buffer]
    expect(back.toString()).toBe('ping')
    socket.destroy()
    expect(proxy.upgrades).toContainEqual({
      port: live,
      host: 'name.example:8450',
      url: '/showdown/websocket',
    })
  })

  it('answers 502 for a dead target, an upgrade too, and goes on', async () => {
    expect((await ask(dead)).status).toBe(502)
    await expect(upgrade(dead)).rejects.toThrow('no upgrade: 502')
    expect((await ask(dead)).status).toBe(502)
  })

  // Last: it ends the proxy.
  it('closes its ports and every connection, the upgraded ones too', async () => {
    const { socket } = await upgrade(live)
    const behind = upgraded.at(-1) as Duplex
    const closed = Promise.all([once(socket, 'close'), once(behind, 'close')])
    await proxy.close()
    await closed
    await expect(ask(live)).rejects.toThrow('ECONNREFUSED')
  })
})
