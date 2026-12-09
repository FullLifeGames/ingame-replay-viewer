import { createServer as createHttpServer } from 'node:http'
import type { Server as HttpServer } from 'node:http'
import { connect, createServer } from 'node:net'
import type { AddressInfo, Server, Socket } from 'node:net'

import { afterEach, describe, expect, it } from 'vitest'

import { SHOWDOWN_SOCKET } from '../src/web/practice/live-names.ts'
import { isShowdownSocket, pipeUpgrade, proxyRequest } from './live-pipe.ts'

const servers: (Server | HttpServer)[] = []
const open: Socket[] = []
afterEach(() => {
  for (const socket of open.splice(0)) socket.destroy()
  for (const server of servers.splice(0)) server.close()
})

const portOf = (server: Server | HttpServer): number => (server.address() as AddressInfo).port

function listening<T extends Server | HttpServer>(server: T): Promise<T> {
  servers.push(server)
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve(server)
    })
  })
}

/** The text a socket has received once `done` holds for it. */
function received(socket: Socket, done: (text: string) => boolean): Promise<string> {
  let text = ''
  return new Promise((resolve) => {
    const check = () => {
      if (done(text)) resolve(text)
    }
    socket.on('data', (chunk: Buffer) => {
      text += chunk.toString('latin1')
      check()
    })
    socket.on('close', () => {
      resolve(text)
    })
  })
}

/** A stand-in for Showdown: it answers the head with 101 and PONG, and keeps what it got. */
async function fakeShowdown() {
  const got: Promise<string>[] = []
  const sockets: Socket[] = []
  const server = await listening(
    createServer((socket) => {
      sockets.push(socket)
      open.push(socket)
      got.push(received(socket, (text) => text.includes('MORE')))
      socket.once('data', () => {
        socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n\r\nPONG')
      })
    }),
  )
  return { port: portOf(server), got, sockets }
}

/** Our server with the pipe to `showdownPort`. */
async function front(showdownPort: number): Promise<number> {
  const server = createHttpServer((_req, res) => {
    res.writeHead(404)
    res.end()
  })
  server.on('upgrade', pipeUpgrade(showdownPort))
  return portOf(await listening(server))
}

const upgradeHead = (path: string) =>
  [
    `GET ${path} HTTP/1.1`,
    'Host: 192.0.2.10:5185',
    'Upgrade: websocket',
    'Connection: Upgrade',
    'X-Forwarded-For: 192.0.2.99',
    'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
    'Sec-WebSocket-Version: 13',
    '',
    'PING',
  ].join('\r\n')

describe('isShowdownSocket', () => {
  it("takes the server's own socket paths, with a query or a closing slash", () => {
    for (const url of [
      SHOWDOWN_SOCKET,
      '/showdown/websocket/',
      '/showdown/websocket?x=1',
      '/showdown/123/abcdefgh/websocket',
      '/showdown/123/abcdefgh/websocket/',
    ]) {
      expect(isShowdownSocket(url), url).toBe(true)
    }
  })

  it('refuses any other path', () => {
    for (const url of [
      '/other/websocket',
      '/showdown/x/websocket.js',
      '/showdown/1.2/abc/websocket',
      '/showdown/1/2/3/websocket',
      '/showdown/1/websocket',
      '/showdown//abc/websocket',
      '/showdown',
      '/x/showdown/websocket',
      '',
    ]) {
      expect(isShowdownSocket(url), url).toBe(false)
    }
  })
})

describe('the pipe to the local Showdown server', () => {
  it('passes the socket to Showdown on loopback and nothing else', async () => {
    const showdown = await fakeShowdown()
    const client = connect(await front(showdown.port), '127.0.0.1')
    open.push(client)
    const answer = received(client, (text) => text.endsWith('PONG'))
    client.write(upgradeHead('/showdown/websocket'))
    expect(await answer).toMatch(/^HTTP\/1\.1 101 Switching Protocols\r\n[^]*\r\n\r\nPONG$/)
    client.write('MORE')
    const text = (await showdown.got[0]) ?? ''
    const [head = '', rest] = text.split('\r\n\r\n')
    const lines = head.split('\r\n')
    expect(lines[0]).toBe('GET /showdown/websocket HTTP/1.1')
    expect(lines).toContain(`Host: 127.0.0.1:${String(showdown.port)}`)
    expect(lines).toContain('Upgrade: websocket')
    expect(lines).toContain('Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==')
    expect(head).not.toMatch(/forwarded|192\.0\.2/i)
    expect(rest).toBe('PINGMORE')
  })

  it('passes a socket at a server-chosen path, as SockJS opens it', async () => {
    const showdown = await fakeShowdown()
    const client = connect(await front(showdown.port), '127.0.0.1')
    open.push(client)
    const answer = received(client, (text) => text.endsWith('PONG'))
    client.write(upgradeHead('/showdown/123/abcdefgh/websocket'))
    expect(await answer).toMatch(/\r\n\r\nPONG$/)
    client.write('MORE')
    const text = (await showdown.got[0]) ?? ''
    expect(text.split('\r\n')[0]).toBe('GET /showdown/123/abcdefgh/websocket HTTP/1.1')
  })

  it('closes an upgrade for any other path, and Showdown sees nothing', async () => {
    const showdown = await fakeShowdown()
    const client = connect(await front(showdown.port), '127.0.0.1')
    const answer = received(client, () => false)
    client.write(upgradeHead('/other'))
    expect(await answer).toBe('')
    expect(showdown.sockets).toEqual([])
  })

  it('closes the socket when Showdown does not answer', async () => {
    const closed = createServer()
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve))
    const port = portOf(closed)
    await new Promise((resolve) => closed.close(resolve))
    const client = connect(await front(port), '127.0.0.1')
    const answer = received(client, () => false)
    client.write(upgradeHead('/showdown/websocket'))
    expect(await answer).toBe('')
  })
})

describe('the proxy to the local Showdown server', () => {
  it('answers 502 when Showdown does not answer', async () => {
    const closed = createServer()
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve))
    const port = portOf(closed)
    await new Promise((resolve) => closed.close(resolve))
    const server = await listening(createHttpServer(proxyRequest(port)))
    const answer = await fetch(`http://127.0.0.1:${String(portOf(server))}/showdown/info`)
    expect([answer.status, await answer.text()]).toEqual([502, 'live: Showdown did not answer'])
  })
})
