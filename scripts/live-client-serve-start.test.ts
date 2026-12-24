// Two windows of one PC (#247): the client's server twice, on two ports of one host, with the start
// page on the first. The client's checkout here is an invented one.
import { generateKeyPairSync } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import type { IncomingHttpHeaders, Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { archiveName } from './gen5-manifest.ts'
import { CLIENT_SOURCE, SERVER_SOURCE } from './live-client.ts'
import { EDITS, PLAY } from './live-client-edits.ts'
import { buildRecord, RECORD_FILE } from './live-client-record.ts'
import { startClientServer } from './live-client-serve.ts'
import { NAME_COOKIES } from './live-login.ts'

const folder = mkdtempSync(join(tmpdir(), 'live-client-serve-start-'))

/** Writes `text` to `path` inside the fixture folder, with its folders. */
function put(path: string, text: string): void {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), text)
}

put(`client/${PLAY}/caches/index-old.html`, 'OLD')
put(`client/${PLAY}/caches/index-new.html`, 'NEW')
put('client/LICENSE', 'AGPL TEXT')
put(`client/${RECORD_FILE}`, JSON.stringify(buildRecord(EDITS, { commit: 'b01d'.padEnd(40, '0') })))
put('server/LICENSE', 'MIT TEXT')
put(`sources/${archiveName(CLIENT_SOURCE)}`, 'CLIENT TAR')
put(`sources/${archiveName(SERVER_SOURCE)}`, 'SERVER TAR')

const signInKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey

/** A port of loopback that is free now. */
async function freePort(): Promise<number> {
  const probe = createServer()
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const { port } = probe.address() as AddressInfo
  await new Promise((resolve) => probe.close(resolve))
  return port
}

/** How often git was asked, so how often the licences page was built. */
let gitCalls = 0
const options = (port: number, friendPort: number) => ({
  host: false,
  port,
  showdownPort: 9,
  checkout: join(folder, 'client'),
  serverCheckout: join(folder, 'server'),
  sources: join(folder, 'sources'),
  signInKey,
  git: (...args: string[]) => {
    gitCalls += 1
    return args[0] === 'status' ? '' : 'c0ffee'.padEnd(40, '0')
  },
  start: {
    friendPort,
    pagePort: 5184,
    teamLines: ['gen5ou]A|x'],
    also: ['https://name.example:8448'],
  },
})

const stop = (server: Server) =>
  new Promise((resolve) => {
    server.closeAllConnections()
    server.close(resolve)
  })

interface Answer {
  status: number
  headers: IncomingHttpHeaders
  body: string
}

function ask(
  port: number,
  path: string,
  method = 'GET',
  { cookie = '', body = '', proto = '' } = {},
) {
  return new Promise<Answer>((resolve, reject) => {
    const headers = {
      ...(cookie === '' ? {} : { cookie }),
      ...(proto === '' ? {} : { 'x-forwarded-proto': proto }),
    }
    const req = request({ host: '127.0.0.1', port, path, method, headers, agent: false }, (res) => {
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

let server: Server
let own = 0
let friend = 0
beforeAll(async () => {
  own = await freePort()
  friend = await freePort()
  server = await startClientServer(options(own, friend))
})
afterAll(async () => {
  await stop(server)
  rmSync(folder, { recursive: true, force: true })
})

/** The `name=value` pairs a response sets. */
const set = (answer: Answer) =>
  (answer.headers['set-cookie'] ?? []).map((cookie) => cookie.split(';')[0])

/** Who the login signs for the window at `port` with `cookie`. */
async function signed(port: number, cookie: string): Promise<string> {
  const answer = await ask(port, '/~~local/action.php?act=upkeep&challstr=4%7Cabc', 'GET', {
    cookie,
  })
  return (JSON.parse(answer.body.slice(1)) as { username: string }).username
}

describe('the second address of the client', () => {
  it('serves the same client and the licences page, built once', async () => {
    for (const port of [own, friend]) {
      expect((await ask(port, '/')).body).toBe('OLD')
      expect((await ask(port, '/licences.html')).body).toContain('AGPL TEXT')
    }
    // One reading of the viewer's commit asks git for the status and for the commit.
    expect(gitCalls).toBe(2)
  })

  it('keeps a name of its own beside the first one’s', async () => {
    const cookie = `${NAME_COOKIES.own}=Alice; ${NAME_COOKIES.friend}=Bob`
    expect(await signed(own, cookie)).toBe('Alice')
    expect(await signed(friend, cookie)).toBe('Bob')
    const form = 'act=getassertion&userid=carol&name=Carol&challstr=4%7Cabc'
    const typed = await ask(friend, '/~~local/action.php', 'POST', { cookie, body: form })
    expect(set(typed)).toEqual([`${NAME_COOKIES.friend}=Carol`])
  })

  it('logs one window out and leaves the other’s name', async () => {
    const out = await ask(friend, '/~~local/action.php?act=logout')
    expect(set(out)).toEqual([`${NAME_COOKIES.friend}=`])
    const first = await ask(own, '/~~local/action.php?act=logout')
    expect(set(first)).toEqual([`${NAME_COOKIES.own}=`])
  })
})

describe('the start page at the client’s server', () => {
  it('answers on the first address, whatever its address’s parameters say', async () => {
    const plain = await ask(own, '/start')
    expect(plain.status).toBe(200)
    expect(plain.body).toContain(`:${String(friend)}/start/friend`)
    const other = await ask(own, '/start?name=Mallory&x=%3Cb%3E')
    expect(other.body).toBe(plain.body)
    expect(other.body).not.toContain('Mallory')
    const named = await ask(own, '/start/you?name=Mallory')
    expect(set(named)).toEqual([`${NAME_COOKIES.own}=Red`])
  })

  // Scene: a proxy in front of the client's server says the browser came over https (#248).
  it('takes the scheme of a proxy in front for the add-on’s link', async () => {
    const secure = await ask(own, '/start', 'GET', { proto: 'https' })
    expect(secure.body).toContain('href="https://name.example:8448/live/addon.user.js"')
    expect((await ask(own, '/start')).body).not.toContain('https://name.example:8448')
  })

  it('names the friend’s window at the second address', async () => {
    const answer = await ask(friend, '/start/friend', 'GET', {
      cookie: `${NAME_COOKIES.own}=Blue`,
    })
    expect([answer.status, set(answer)]).toEqual([200, [`${NAME_COOKIES.friend}=Red`]])
    // The second address has no start page: /start there is the client's, as a room's name.
    expect((await ask(friend, '/start')).body).toBe('OLD')
  })

  it('answers HEAD without a body and refuses POST', async () => {
    const head = await ask(own, '/start', 'HEAD')
    expect([head.status, head.body]).toEqual([200, ''])
    expect(Number(head.headers['content-length'])).toBeGreaterThan(0)
    for (const path of ['/start', '/start/you']) {
      const post = await ask(own, path, 'POST')
      expect([post.status, post.headers.allow]).toEqual([405, 'GET, HEAD'])
    }
  })
})

describe('the start and the end of both', () => {
  it('ends the second with the first', async () => {
    const ports = [await freePort(), await freePort()] as const
    const first = await startClientServer(options(...ports))
    await stop(first)
    for (const port of ports) await expect(ask(port, '/')).rejects.toThrow('ECONNREFUSED')
  })

  it('leaves neither behind when one address is taken', async () => {
    for (const taken of [0, 1]) {
      const ports = [await freePort(), await freePort()] as const
      const blocker = createServer((_req, res) => res.end('BLOCKER'))
      await new Promise<void>((resolve) => blocker.listen(ports[taken], '127.0.0.1', resolve))
      await expect(startClientServer(options(...ports))).rejects.toThrow('EADDRINUSE')
      await expect(ask(ports[1 - taken] ?? 0, '/')).rejects.toThrow('ECONNREFUSED')
      await stop(blocker)
    }
  })
})
