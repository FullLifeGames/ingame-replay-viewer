import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import type { Server } from 'node:http'
import { connect, createServer as createNetServer } from 'node:net'
import type { AddressInfo, Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { LIVE_PORTS, liveRoutes, startStandIn } from './live-serve.ts'

const folder = mkdtempSync(join(tmpdir(), 'live-serve-'))
const servers: Server[] = []
const sockets: Socket[] = []

beforeAll(() => {
  mkdirSync(join(folder, 'assets'))
  writeFileSync(join(folder, 'live.html'), '<p>live page</p>')
  writeFileSync(join(folder, 'showdown.html'), '<p>stand-in page</p>')
  writeFileSync(join(folder, 'assets', 'page.js'), 'export {}')
  mkdirSync(join(folder, 'gen5'))
  writeFileSync(join(folder, 'gen5', 'index.html'), '<p>Gen 5 page</p>')
})

afterAll(() => {
  for (const socket of sockets) socket.destroy()
  for (const server of servers) server.close()
  rmSync(folder, { recursive: true, force: true })
})

const portOf = (server: Server): number => (server.address() as AddressInfo).port

interface Answer {
  status: number
  type: string | undefined
  location: string | undefined
  body: string
}

/** GET `path` on 127.0.0.1:`port`, asked under the address `host`. */
function get(port: number, path: string, host = `127.0.0.1:${String(port)}`): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const asked = request({ host: '127.0.0.1', port, path, headers: { Host: host } }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => (body += chunk))
      res.on('end', () => {
        const { 'content-type': type, location } = res.headers
        resolve({ status: res.statusCode ?? 0, type, location, body })
      })
    })
    asked.on('error', reject)
    asked.end()
  })
}

/** The page server's live routes alone; every other path answers 418. */
async function pageServer(): Promise<number> {
  const routes = liveRoutes({
    addonCode: '/* the add-on */',
    builtAt: 0,
    standInPort: 5185,
    folder,
    gen5Folder: join(folder, 'gen5'),
  })
  const server = createServer((req, res) => {
    if (routes(req, res)) return
    res.writeHead(418)
    res.end()
  })
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return portOf(server)
}

describe('the live routes of the page server', () => {
  it('serves the script for our live page, the stand-in and Showdown’s battle pages alone', async () => {
    const port = await pageServer()
    const script = await get(port, '/live/addon.user.js', '192.0.2.10:5184')
    expect(script.status).toBe(200)
    expect(script.type).toBe('text/javascript; charset=utf-8')
    const header = script.body.split('// ==/UserScript==')[0] ?? ''
    const matches = header.split('\n').filter((line) => line.startsWith('// @match'))
    expect(matches).toEqual([
      '// @match       http://192.0.2.10:5184/live/*',
      '// @match       http://192.0.2.10:5185/battle-*',
      '// @match       https://play.pokemonshowdown.com/battle-*',
    ])
    expect(header.split('\n').filter((line) => line.startsWith('// @grant'))).toHaveLength(5)
    expect(script.body.endsWith('/* the add-on */')).toBe(true)
    expect((await get(port, '/live/addon.user.js', 'evil/x')).status).toBe(400)
    expect((await get(port, '/live/addon.user.js', 'user@192.0.2.10')).status).toBe(400)
  })

  it('answers the Gen 5 page at /live/ and the bare page beside it, and no other file', async () => {
    const port = await pageServer()
    const page = await get(port, '/live/')
    expect([page.status, page.type, page.body]).toEqual([200, 'text/html', '<p>Gen 5 page</p>'])
    const bare = await get(port, '/live/text.html')
    expect([bare.status, bare.type, bare.body]).toEqual([200, 'text/html', '<p>live page</p>'])
    expect((await get(port, '/live/assets/page.js')).type).toBe('text/javascript')
    expect((await get(port, '/live')).location).toBe('/live/')
    expect((await get(port, '/live/live.html')).status).toBe(404)
    expect((await get(port, '/live/index.html')).status).toBe(404)
    expect((await get(port, '/live/showdown.html')).status).toBe(404)
    expect((await get(port, '/live/assets/../showdown.html')).status).toBe(404)
    expect((await get(port, '/')).status).toBe(418)
    expect((await get(port, '/lively')).status).toBe(418)
  })
})

/** Starts the stand-in; Showdown's port is a server of the spec that keeps what it got. */
async function standIn() {
  let reached: (head: string) => void = () => undefined
  const got = new Promise<string>((resolve) => {
    reached = resolve
  })
  const showdown = createNetServer((socket) => {
    sockets.push(socket)
    let text = ''
    socket.on('data', (chunk: Buffer) => {
      text += chunk.toString('latin1')
      if (text.includes('\r\n\r\n')) reached(text)
    })
  })
  await new Promise<void>((resolve) => showdown.listen(0, '127.0.0.1', resolve))
  const showdownPort = (showdown.address() as AddressInfo).port
  const server = await startStandIn({ host: false, port: 0, showdownPort, folder })
  servers.push(server, showdown as unknown as Server)
  return { port: portOf(server), got }
}

describe('the stand-in server', () => {
  it('uses the three ports of the plan', () => {
    expect(LIVE_PORTS).toEqual({ page: 5184, standIn: 5185, showdown: 5190 })
  })

  it('answers the stand-in under any battle address', async () => {
    const { port } = await standIn()
    for (const path of ['/', '/battle-gen5randombattle-1', '/battle-gen5ou-1000000001?x=1']) {
      const page = await get(port, path)
      expect([page.status, page.type, page.body], path).toEqual([
        200,
        'text/html',
        '<p>stand-in page</p>',
      ])
    }
    expect((await get(port, '/assets/page.js')).status).toBe(200)
    expect((await get(port, '/live/')).status).toBe(404)
    expect((await get(port, '/live/addon.user.js')).status).toBe(404)
    expect((await get(port, '/showdown.html')).status).toBe(404)
  })

  it('passes the battle socket on to Showdown', async () => {
    const { port, got } = await standIn()
    const client = connect(port, '127.0.0.1')
    sockets.push(client)
    const head = 'GET /showdown/websocket HTTP/1.1\r\nHost: 192.0.2.10:5185\r\nUpgrade: websocket'
    client.write(`${head}\r\nConnection: Upgrade\r\n\r\n`)
    expect(await got).toMatch(/^GET \/showdown\/websocket HTTP\/1\.1\r\n/)
  })
})
