// The page server's routes for Emerald's page (#194): /live/emerald/ with its assets, its
// licences page and the four files it fetches, and never the built module or a ROM (ADR 0002).
import { createServer, type IncomingHttpHeaders, request } from 'node:http'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { ROM_FILES } from '../src/web/rom-files.ts'
import { WASM_FILES } from '../src/web/wasm/files.ts'
import { EMERALD_PREFIX, type EmeraldFolders } from './live-emerald-files.ts'
import { liveRoutes } from './live-serve-routes.ts'
import { folder, get, portOf, servers } from './live-serve-helpers.ts'

const root = mkdtempSync(join(tmpdir(), 'live-emerald-'))
const emerald: EmeraldFolders = {
  page: join(root, 'page'),
  rom: join(root, 'rom'),
  wasm: join(root, 'wasm'),
}

beforeAll(() => {
  mkdirSync(join(emerald.page, 'live', 'emerald'), { recursive: true })
  mkdirSync(join(emerald.page, 'assets'))
  mkdirSync(emerald.rom)
  mkdirSync(emerald.wasm)
  writeFileSync(join(emerald.page, 'live', 'emerald', 'index.html'), '<p>Emerald page</p>')
  writeFileSync(join(emerald.page, 'licences.html'), '<p>licences</p>')
  writeFileSync(join(emerald.page, 'assets', 'main.js'), 'export {}')
  writeFileSync(join(emerald.page, 'assets', 'dump.gba'), 'not a game')
  writeFileSync(join(emerald.rom, 'irv-emerald.bps'), 'rom patch')
  writeFileSync(join(emerald.rom, 'replay-slot.json'), '{}')
  writeFileSync(join(emerald.rom, 'irv-emerald.gba'), 'a built game')
  writeFileSync(join(emerald.wasm, 'irv-emerald.js'), 'glue')
  writeFileSync(join(emerald.wasm, 'irv-emerald-wasm.bps'), 'module patch')
  writeFileSync(join(emerald.wasm, 'irv-emerald.wasm'), 'the built module')
})
afterAll(() => {
  rmSync(root, { recursive: true, force: true })
})

async function pageServer(
  extra: { emerald?: EmeraldFolders; also?: string[]; clientPort?: number } = {
    emerald,
  },
): Promise<number> {
  const routes = liveRoutes({
    addonCode: '/* the add-on */',
    builtAt: 0,
    standInPort: 5185,
    folder,
    gen5Folder: join(folder, 'gen5'),
    ...extra,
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

/** GET with the headers of a proxy in front, which the helper's `get` cannot send. */
function ask(
  port: number,
  path: string,
  host = `127.0.0.1:${String(port)}`,
  headers: Record<string, string> = {},
): Promise<{ headers: IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port, path, headers: { Host: host, ...headers } }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => (body += chunk))
      res.on('end', () => {
        resolve({ headers: res.headers, body })
      })
    })
      .on('error', reject)
      .end()
  })
}

const matchesOf = (body: string): string[] =>
  (body.split('// ==/UserScript==')[0] ?? '')
    .split('\n')
    .filter((line) => line.startsWith('// @match'))
    .map((line) => line.slice('// @match'.length).trim())

describe('Emerald’s page on the page server', () => {
  it('answers the page, its assets, its licences and the four files, all isolated', async () => {
    const port = await pageServer()
    const page = await get(port, EMERALD_PREFIX)
    expect([page.status, page.type, page.body]).toEqual([200, 'text/html', '<p>Emerald page</p>'])
    expect((await get(port, `${EMERALD_PREFIX}assets/main.js`)).type).toBe('text/javascript')
    expect((await get(port, `${EMERALD_PREFIX}licences.html`)).body).toBe('<p>licences</p>')
    for (const [name, body] of [
      [ROM_FILES.patch, 'rom patch'],
      [ROM_FILES.slot, '{}'],
      [WASM_FILES.glue, 'glue'],
      [WASM_FILES.patch, 'module patch'],
    ] as const) {
      const answer = await get(port, `${EMERALD_PREFIX}${name}`)
      expect([answer.status, answer.body]).toEqual([200, body])
    }
    expect((await get(port, '/live/emerald')).location).toBe(EMERALD_PREFIX)
  })

  it('sets the isolation headers on the page and a file', async () => {
    const port = await pageServer()
    for (const path of [EMERALD_PREFIX, `${EMERALD_PREFIX}${ROM_FILES.patch}`]) {
      const { headers } = await ask(port, path)
      expect(headers['cross-origin-opener-policy']).toBe('same-origin')
      expect(headers['cross-origin-embedder-policy']).toBe('require-corp')
    }
  })

  it('never serves the built module, a game, or any other name', async () => {
    const port = await pageServer()
    for (const path of [
      'wasm/irv-emerald.wasm',
      'rom/irv-emerald.gba',
      'assets/dump.gba',
      'assets/../rom/irv-emerald.bps',
      'assets/../../page/licences.html',
      '../index.html',
      '%2e%2e/index.html',
      'rom/build-info.json',
      'rom/',
      'wasm/',
      'assets/',
      'index.html',
      'live/emerald/index.html',
    ]) {
      expect([path, (await get(port, `${EMERALD_PREFIX}${path}`)).status]).toEqual([path, 404])
    }
  })

  it('leaves Black 2’s page at /live/ and answers 404 for Emerald without its files', async () => {
    const port = await pageServer({ emerald })
    expect((await get(port, '/live/')).body).toBe('<p>Gen 5 page</p>')
    expect((await get(port, '/live/text.html')).body).toBe('<p>live page</p>')
    const bare = await pageServer({})
    expect((await get(bare, EMERALD_PREFIX)).status).toBe(404)
    expect((await get(bare, `${EMERALD_PREFIX}${ROM_FILES.patch}`)).status).toBe(404)
  })
})

describe('the add-on’s addresses', () => {
  const FIRST = '192.0.2.10:5184'
  const SECOND = 'emerald.example'

  it('writes https for our page when the request came through https', async () => {
    const port = await pageServer({ emerald })
    const sent = (await ask(port, '/live/addon.user.js', SECOND, { 'X-Forwarded-Proto': 'https' }))
      .body
    expect(matchesOf(sent)).toEqual([
      'https://emerald.example/live/*',
      'http://emerald.example:5185/*',
      'https://play.pokemonshowdown.com/*',
    ])
  })

  it('names no page of Emerald where it serves none', async () => {
    const port = await pageServer({})
    const script = (await get(port, '/live/addon.user.js', FIRST)).body
    expect(script).toContain('const irvPages = ["http://192.0.2.10:5184/live/"];\n')
  })

  it('takes the plain scheme without the header or with another value', async () => {
    const port = await pageServer({ emerald })
    expect(matchesOf((await get(port, '/live/addon.user.js', FIRST)).body)[0]).toBe(
      'http://192.0.2.10:5184/live/*',
    )
  })

  it('adds each --also address with its stand-in and client, and gives equal sets from both', async () => {
    const also = ['http://192.0.2.10:5184', 'https://emerald.example']
    const port = await pageServer({ emerald, also, clientPort: 5189 })
    const here = matchesOf((await get(port, '/live/addon.user.js', FIRST)).body)
    const there = matchesOf(
      (await ask(port, '/live/addon.user.js', SECOND, { 'X-Forwarded-Proto': 'https' })).body,
    )
    expect([...here].sort()).toEqual([...there].sort())
    // The battle room's frame takes our page at the address of the page it stands in (#247).
    const script = (await get(port, '/live/addon.user.js', FIRST)).body
    expect(script).toContain(
      'const irvPages = ["http://192.0.2.10:5184/live/","http://192.0.2.10:5184/live/emerald/",' +
        '"https://emerald.example/live/","https://emerald.example/live/emerald/"];\n',
    )
    expect(here).toEqual([
      'http://192.0.2.10:5184/live/*',
      'http://192.0.2.10:5185/*',
      'http://192.0.2.10:5189/*',
      'https://emerald.example/live/*',
      'http://emerald.example:5185/*',
      'http://emerald.example:5189/*',
      'https://play.pokemonshowdown.com/*',
    ])
  })
})
