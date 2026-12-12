import { generateKeyPairSync } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import type { IncomingHttpHeaders, IncomingMessage, Server } from 'node:http'
import { connect } from 'node:net'
import type { AddressInfo, Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { archiveName } from './gen5-manifest.ts'
import { CLIENT_SOURCE, SERVER_SOURCE } from './live-client.ts'
import { EDITS, PLAY } from './live-client-edits.ts'
import { buildRecord, RECORD_FILE } from './live-client-record.ts'
import { startClientServer } from './live-client-serve.ts'

const folder = mkdtempSync(join(tmpdir(), 'live-client-serve-'))
const checkout = join(folder, 'client')
const site = join(checkout, PLAY)

/** Writes `text` to `path` inside the fixture folder, with its folders. */
function put(path: string, text: string): void {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), text)
}

put(`client/${PLAY}/caches/index-old.html`, 'OLD')
put(`client/${PLAY}/caches/index-new.html`, 'NEW')
put(`client/${PLAY}/js/client-main.js`, 'MAIN')
put(`client/${PLAY}/style/fonts/font.woff2`, 'FONT')
put(`client/${PLAY}/.htaccess`, 'HTACCESS')
put(`client/${PLAY}/crossdomain.php`, 'PHP')
put('client/config/config.js', 'CONFIG')
put('client/node_modules/x/index.js', 'MODULE')
put('client/caches/pokemon-showdown/server.js', 'SERVER')
put('outside/secret.txt', 'SECRET')
put('client/LICENSE', 'AGPL TEXT')
put(`client/${RECORD_FILE}`, JSON.stringify(buildRecord(EDITS, { commit: 'b01d'.padEnd(40, '0') })))
put('server/LICENSE', 'MIT TEXT')
put(`sources/${archiveName(CLIENT_SOURCE)}`, 'CLIENT TAR')
put(`sources/${archiveName(SERVER_SOURCE)}`, 'SERVER TAR')
put('sources/other.tar.gz', 'OTHER')
mkdirSync(join(site, 'config'))
symlinkSync('../../config/config.js', join(site, 'config', 'config.js'))
symlinkSync('../../outside/secret.txt', join(site, 'leak.txt'))
symlinkSync('../node_modules/x/index.js', join(site, 'module.js'))
symlinkSync('../caches/pokemon-showdown/server.js', join(site, 'server.js'))

const signInKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey

const sockets: Socket[] = []
afterEach(() => {
  for (const socket of sockets.splice(0)) socket.destroy()
})
afterAll(() => {
  rmSync(folder, { recursive: true, force: true })
})

const portOf = (server: Server): number => (server.address() as AddressInfo).port

/** A stand-in for Showdown on loopback: it keeps each request and each upgrade it got. */
async function fakeShowdown() {
  const asked: { url: string; headers: IncomingHttpHeaders }[] = []
  const upgraded: string[] = []
  const server = createServer((req, res) => {
    asked.push({ url: req.url ?? '', headers: req.headers })
    res.writeHead(200, { 'Content-Type': 'application/json; charset=UTF-8' })
    res.end('{"websocket":true}')
  })
  server.on('upgrade', (req: IncomingMessage, socket: Socket) => {
    upgraded.push(req.url ?? '')
    sockets.push(socket)
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n\r\nPONG')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { server, port: portOf(server), asked, upgraded }
}

let showdown: Awaited<ReturnType<typeof fakeShowdown>>
let port = 0
beforeAll(async () => {
  showdown = await fakeShowdown()
  const server = await startClientServer({
    host: false,
    port: 0,
    showdownPort: showdown.port,
    checkout,
    serverCheckout: join(folder, 'server'),
    sources: join(folder, 'sources'),
    signInKey,
    git: (...args) => (args[0] === 'status' ? '' : 'c0ffee'.padEnd(40, '0')),
  })
  port = portOf(server)
  return () => {
    for (const each of [server, showdown.server]) {
      each.closeAllConnections()
      each.close()
    }
  }
})

interface Answer {
  status: number
  headers: IncomingHttpHeaders
  body: string
}

/** Asks the client server for `path` as written, with no normalizing of the path. */
function ask(path: string, method = 'GET', headers: Record<string, string> = {}, body = '') {
  return new Promise<Answer>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
      let text = ''
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => {
        text += chunk
      })
      res.on('end', () => {
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body: text })
      })
    })
    req.on('error', reject)
    req.end(body)
  })
}

/** What a raw upgrade at `path` gets back before the socket closes or Showdown answers. */
function upgrade(path: string): Promise<string> {
  const client = connect(port, '127.0.0.1')
  sockets.push(client)
  let text = ''
  return new Promise((resolve) => {
    client.on('data', (chunk: Buffer) => {
      text += chunk.toString('latin1')
      if (text.endsWith('PONG')) resolve(text)
    })
    client.on('close', () => {
      resolve(text)
    })
    client.write(
      [
        `GET ${path} HTTP/1.1`,
        'Host: 192.0.2.10:5192',
        'Upgrade: websocket',
        'Connection: Upgrade',
        'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
        'Sec-WebSocket-Version: 13',
        '',
        '',
      ].join('\r\n'),
    )
  })
}

describe("the index pages, by Showdown's own rule", () => {
  it("answers the old client at / and at a room's or a battle's address", async () => {
    for (const path of ['/', '/lobby', '/battle-gen5ou-1', '/oldclient']) {
      const answer = await ask(path)
      expect([path, answer.status, answer.body]).toEqual([path, 200, 'OLD'])
      expect(answer.headers['content-type']).toBe('text/html')
      expect(answer.headers['cache-control']).toBe('no-store')
      expect(Object.keys(answer.headers).filter((name) => name.startsWith('cross-origin'))).toEqual(
        [],
      )
    }
  })

  it('answers the new client with the cookie, and at its own addresses always', async () => {
    const cookie = { Cookie: 'a=b; preactalpha=1' }
    for (const path of ['/', '/battle-gen5ou-1']) {
      expect((await ask(path, 'GET', cookie)).body).toBe('NEW')
    }
    expect((await ask('/oldclient', 'GET', cookie)).body).toBe('OLD')
    for (const path of ['/newclient', '/beta', '/preactalpha', '/preactbeta', '/dm-someone']) {
      expect((await ask(path)).body).toBe('NEW')
    }
  })

  it('answers no page for a path that is not a room', async () => {
    for (const path of ['/-lobby', '/battle_1', '/lobby/x']) {
      expect((await ask(path)).status).toBe(404)
    }
  })
})

describe('the built files', () => {
  it('sends a file of the site with its type, the config through its link', async () => {
    const main = await ask('/js/client-main.js?a1b2c3')
    expect([main.status, main.body, main.headers['content-type']]).toEqual([
      200,
      'MAIN',
      'text/javascript',
    ])
    const config = await ask('/config/config.js')
    expect([config.status, config.body, config.headers['cache-control']]).toEqual([
      200,
      'CONFIG',
      'no-store',
    ])
    expect((await ask('/style/fonts/font.woff2')).headers['content-type']).toBe('font/woff2')
  })

  it('refuses a dot segment, the caches, a PHP page, a climb and a link out', async () => {
    for (const path of [
      '/.htaccess',
      '/crossdomain.php',
      '/caches/index-old.html',
      '/%2e%2e/x',
      '/%2e%2e/%2e%2e/outside/secret.txt',
      '/js/%2e%2e/caches/index-old.html',
      '/leak.txt',
      '/module.js',
      '/server.js',
      '/js/',
      '/%zz',
    ]) {
      const answer = await ask(path)
      expect([path, answer.status]).toEqual([path, 404])
      expect(answer.body).not.toMatch(/SECRET|MODULE|SERVER|HTACCESS|PHP|OLD/)
    }
  })

  it('answers HEAD and refuses any other method', async () => {
    const head = await ask('/js/client-main.js', 'HEAD')
    expect([head.status, head.body, head.headers['content-length']]).toEqual([200, '', '4'])
    for (const method of ['POST', 'PUT', 'DELETE']) {
      const answer = await ask('/js/client-main.js', method)
      expect([method, answer.status, answer.headers.allow]).toEqual([method, 405, 'GET, HEAD'])
    }
  })
})

describe('the licences page and the archives', () => {
  it('answers the page, built at start, and each archive', async () => {
    const page = await ask('/licences.html')
    expect([page.status, page.headers['content-type'], page.headers['cache-control']]).toEqual([
      200,
      'text/html; charset=utf-8',
      'no-store',
    ])
    expect(page.body).toContain('c0ffee'.padEnd(40, '0'))
    expect(page.body).toContain('AGPL TEXT')
    for (const [source, body] of [
      [CLIENT_SOURCE, 'CLIENT TAR'],
      [SERVER_SOURCE, 'SERVER TAR'],
    ] as const) {
      expect(page.body).toContain(`href="/source/${archiveName(source)}"`)
      const archive = await ask(`/source/${archiveName(source)}`)
      expect([archive.status, archive.body]).toEqual([200, body])
      expect(archive.headers['content-type']).toBe('application/gzip')
    }
  })

  it('serves no record of the edits, which lies outside the client folder', async () => {
    expect((await ask(`/${RECORD_FILE}`)).status).toBe(404)
  })

  it('answers no other name under /source/ and only GET and HEAD for the page', async () => {
    const client = archiveName(CLIENT_SOURCE)
    for (const path of ['/source/other.tar.gz', '/source/', '/source/%2e%2e/client/LICENSE']) {
      const answer = await ask(path)
      expect([path, answer.status]).toEqual([path, 404])
      expect(answer.body).toMatch(/^live-client: no \/source\//)
    }
    expect((await ask(`/source/${client}/x`)).status).toBe(404)
    expect((await ask('/licences.html', 'HEAD')).status).toBe(200)
    expect((await ask('/licences.html', 'POST')).status).toBe(405)
  })
})

describe('the login', () => {
  it("answers the acts by POST and by GET at the local server's address", async () => {
    const form = { 'Content-Type': 'application/x-www-form-urlencoded' }
    const upkeep = await ask('/~~local/action.php', 'POST', form, 'act=upkeep&challstr=4%7Cabc')
    expect([upkeep.status, upkeep.body]).toEqual([200, ']{"loggedin":false,"username":""}'])
    const teams = await ask('/~~local/action.php?act=getteams')
    expect([teams.status, teams.body]).toEqual([200, ']{"teams":[]}'])
    expect((await ask('/~~local/action.php', 'PUT')).status).toBe(405)
    expect((await ask('/~~other/action.php', 'POST', form, 'act=upkeep')).status).toBe(405)
  })
})

describe('the way to Showdown', () => {
  it('proxies a SockJS request to loopback with its own Host and no forwarding headers', async () => {
    const answer = await ask('/showdown/info?t=1', 'GET', {
      Host: '192.0.2.10:5192',
      'X-Forwarded-For': '192.0.2.99',
      Forwarded: 'for=192.0.2.99',
      'X-Real-IP': '192.0.2.99',
    })
    expect([answer.status, answer.body]).toEqual([200, '{"websocket":true}'])
    expect(answer.headers['content-type']).toBe('application/json; charset=UTF-8')
    const asked = showdown.asked.at(-1)
    expect(asked?.url).toBe('/showdown/info?t=1')
    expect(asked?.headers.host).toBe(`127.0.0.1:${String(showdown.port)}`)
    expect(JSON.stringify(asked?.headers)).not.toMatch(/192\.0\.2|forwarded|real-ip/i)
  })

  it("pipes the upgrades at the server's socket paths and closes the rest", async () => {
    expect(await upgrade('/showdown/websocket')).toMatch(/^HTTP\/1\.1 101 [^]*PONG$/)
    expect(await upgrade('/showdown/123/abcdefgh/websocket')).toMatch(/PONG$/)
    expect(await upgrade('/showdown/x/websocket.js')).toBe('')
    expect(await upgrade('/other/websocket')).toBe('')
    expect(showdown.upgraded).toEqual(['/showdown/websocket', '/showdown/123/abcdefgh/websocket'])
  })
})
