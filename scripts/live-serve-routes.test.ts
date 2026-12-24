import { createServer } from 'node:http'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'

import { describe, expect, it } from 'vitest'

import { folder, get, portOf, servers } from './live-serve-helpers.ts'
import { liveRoutes } from './live-serve-routes.ts'
import { LIVE_PORTS } from './live-serve.ts'

/** The page server's live routes alone, with Showdown's client on `clientPort` if given and
 * `addonCode` as the add-on's bundle; every other path answers 418. */
async function pageServer(
  clientPort?: number,
  addonCode = '/* the add-on */',
  also: { also?: string[]; alsoClient?: string[] } = {},
): Promise<number> {
  const routes = liveRoutes({
    ...also,
    addonCode,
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

const matchesOf = (script: string) =>
  script.split('\n').filter((line) => line.startsWith('// @match'))

describe('the live routes of the page server', () => {
  // Scene: the start page of the two windows (#247). The add-on runs in your window, start page
  // included, and in no page of the friend's.
  it('matches the client’s port, its start page with it, and never the friend’s', async () => {
    const port = await pageServer(LIVE_PORTS.client)
    const { body } = await get(port, '/live/addon.user.js', '192.0.2.10:5184')
    expect(body).toContain('// @match       http://192.0.2.10:5189/*\n')
    expect(body).not.toContain(String(LIVE_PORTS.friend))
  })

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

  // The add-on's frame in the battle room takes the page's address from this line (#247).
  it('names the live page’s address in a line before the bundle', async () => {
    const script = await get(await pageServer(5189), '/live/addon.user.js', '192.0.2.10:5184')
    const code = script.body.split('// ==/UserScript==\n')[1] ?? ''
    expect(code).toBe('const irvPages = ["http://192.0.2.10:5184/live/"];\n/* the add-on */')
  })

  // Scene: the client on the build machine also opened over https, behind a proxy (#248).
  it('matches each further address of the client, beside the client’s port at each page', async () => {
    const also = { alsoClient: ['https://name.example:8450'] }
    const script = await get(
      await pageServer(5189, '', also),
      '/live/addon.user.js',
      '192.0.2.10:5184',
    )
    expect(matchesOf(script.body)).toEqual([
      '// @match       http://192.0.2.10:5184/live/*',
      '// @match       http://192.0.2.10:5185/*',
      '// @match       http://192.0.2.10:5189/*',
      '// @match       https://name.example:8450/*',
      '// @match       https://play.pokemonshowdown.com/*',
    ])
    expect(script.body).toContain('const irvPages = ["http://192.0.2.10:5184/live/"];')
  })

  // Violentmonkey knows a script by its name and namespace, so a second install replaces the first:
  // with every address named, each install holds the same addresses.
  it('is one script with the same addresses from each address that was named', async () => {
    const port = await pageServer(5189, '', {
      also: ['http://192.0.2.10:5184', 'https://name.example:8448'],
      alsoClient: ['https://name.example:8450'],
    })
    const plain = await get(port, '/live/addon.user.js', '192.0.2.10:5184')
    const secure = await get(port, '/live/addon.user.js', {
      Host: 'name.example:8448',
      'X-Forwarded-Proto': 'https',
    })
    const identity = (body: string) => body.match(/^\/\/ @(?:name|namespace) .*$/gm)
    expect(identity(secure.body)).toEqual(identity(plain.body))
    expect(identity(plain.body)).toHaveLength(2)
    expect(matchesOf(secure.body).sort()).toEqual(matchesOf(plain.body).sort())
    expect(matchesOf(plain.body)).toContain('// @match       https://name.example:8450/*')
    const pages = (body: string) => /const irvPages = (.*);/.exec(body)?.[1]
    expect((JSON.parse(pages(secure.body) ?? '[]') as string[])[0]).toBe(
      'https://name.example:8448/live/',
    )
  })

  // The bundle opens with a bracket, which a line without its semicolon would call.
  it('keeps the bundle after that line a statement of its own', async () => {
    const port = await pageServer(5189, '(() => { seen.push(irvPages.length) })()')
    const { body } = await get(port, '/live/addon.user.js', '192.0.2.10:5184')
    const seen: number[] = []
    runInNewContext(body, { seen })
    expect(seen).toEqual([1])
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
