import { generateKeyPairSync } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import type { Server } from 'node:http'
import { connect, createServer as createNetServer } from 'node:net'
import type { AddressInfo, Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { PICKED_TEAM_PATH, PRACTICE_TEAMS_PATH } from '../src/web/practice/live-names.ts'
import { LIVE_PORTS, liveRoutes, startLiveClient, startStandIn } from './live-serve.ts'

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

/** GET `path` on 127.0.0.1:`port`, asked under the address `host`; or another method. */
function get(
  port: number,
  path: string,
  host = `127.0.0.1:${String(port)}`,
  method = 'GET',
): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const options = { host: '127.0.0.1', port, path, method, headers: { Host: host } }
    const asked = request(options, (res) => {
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

/** The page server's live routes alone, with Showdown's client on `clientPort` if given; every
 * other path answers 418. */
async function pageServer(clientPort?: number): Promise<number> {
  const routes = liveRoutes({
    addonCode: '/* the add-on */',
    builtAt: 0,
    standInPort: 5185,
    ...(clientPort === undefined ? {} : { clientPort }),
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
  it('serves the script for our live page, the stand-in and Showdown’s client alone', async () => {
    const port = await pageServer()
    const script = await get(port, '/live/addon.user.js', '192.0.2.10:5184')
    expect(script.status).toBe(200)
    expect(script.type).toBe('text/javascript; charset=utf-8')
    const header = script.body.split('// ==/UserScript==')[0] ?? ''
    const matches = header.split('\n').filter((line) => line.startsWith('// @match'))
    expect(matches).toEqual([
      '// @match       http://192.0.2.10:5184/live/*',
      '// @match       http://192.0.2.10:5185/*',
      '// @match       https://play.pokemonshowdown.com/*',
    ])
    expect(header.split('\n').filter((line) => line.startsWith('// @grant'))).toHaveLength(5)
    expect(script.body.endsWith('/* the add-on */')).toBe(true)
    expect((await get(port, '/live/addon.user.js', 'evil/x')).status).toBe(400)
    expect((await get(port, '/live/addon.user.js', 'user@192.0.2.10')).status).toBe(400)
  })

  it('lists Showdown’s client on the build machine when it runs', async () => {
    const script = await get(await pageServer(5189), '/live/addon.user.js', '192.0.2.10:5184')
    const header = script.body.split('// ==/UserScript==')[0] ?? ''
    expect(header.split('\n').filter((line) => line.startsWith('// @match'))).toEqual([
      '// @match       http://192.0.2.10:5184/live/*',
      '// @match       http://192.0.2.10:5185/*',
      '// @match       http://192.0.2.10:5189/*',
      '// @match       https://play.pokemonshowdown.com/*',
    ])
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

/** The teams the stand-in offers in the specs. */
const TEAMS = [
  { name: 'Starmie, Ferrothorn and 4 more', team: 'Starmie|||-|hydropump|||||||' },
  { name: 'Tyranitar, Jirachi and 4 more', team: 'Tyranitar|||-|pursuit|||||||' },
]

/** Starts the stand-in; Showdown's port is a server of the spec that keeps what it got. */
async function standIn(picked: (index: number) => void = () => undefined) {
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
  const server = await startStandIn({
    host: false,
    port: 0,
    showdownPort,
    folder,
    teams: TEAMS,
    picked,
  })
  servers.push(server, showdown as unknown as Server)
  return { port: portOf(server), got }
}

describe('the stand-in server', () => {
  it('uses the four ports of the plan', () => {
    expect(LIVE_PORTS).toEqual({ page: 5184, standIn: 5185, showdown: 5190, client: 5189 })
  })

  it('starts no server of Showdown’s client without its port, as the e2e runs', async () => {
    const said: string[] = []
    const ports = { page: 5186, standIn: 5187, showdown: 5191 }
    const key = generateKeyPairSync('rsa', { modulusLength: 1024 }).privateKey
    expect(await startLiveClient(ports, false, key, (line) => said.push(line))).toBeUndefined()
    expect(said).toEqual([])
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

  it('serves the practice teams packed, and hears which one the player took', async () => {
    const picks: number[] = []
    const { port } = await standIn((index) => picks.push(index))
    const teams = await get(port, PRACTICE_TEAMS_PATH)
    expect([teams.status, teams.type]).toEqual([200, 'application/json'])
    expect(JSON.parse(teams.body)).toEqual(TEAMS)
    const host = `127.0.0.1:${String(port)}`
    expect((await get(port, `${PICKED_TEAM_PATH}1`, host, 'POST')).status).toBe(204)
    expect((await get(port, `${PICKED_TEAM_PATH}2`, host, 'POST')).status).toBe(404)
    expect((await get(port, `${PICKED_TEAM_PATH}x`, host, 'POST')).status).toBe(404)
    expect((await get(port, `${PICKED_TEAM_PATH}0`)).status).toBe(404)
    expect((await get(port, '/', host, 'POST')).status).toBe(405)
    expect(picks).toEqual([1])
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
