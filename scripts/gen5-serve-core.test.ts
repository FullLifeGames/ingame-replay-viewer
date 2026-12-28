// The core on both servers (#266): our own build at its path where the machine holds one, a 404
// where it holds none, and the published core of the fetched site either way, which the page then
// takes (src/web/gen5/core-fetch.ts).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { coresFor, OWN_CORE_PATH } from '../src/gen5/unpacker'
import { startBuiltServer } from './gen5-built'
import { placeOwnCore } from './gen5-own-core'
import { ownCoreMount } from './gen5-serve'

const PUBLISHED =
  coresFor({ threads: false, core: 'emulatorjs', webgl2: true }).tries[0]?.path ?? ''
const root = mkdtempSync(join(tmpdir(), 'gen5-serve-core-'))
const servers: Server[] = []

afterAll(() => {
  for (const server of servers) server.close()
  rmSync(root, { recursive: true, force: true })
})

function written(file: string, text: string): string {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
  return file
}

const at = (server: Server, path: string) => {
  servers.push(server)
  return fetch(`http://127.0.0.1:${String((server.address() as AddressInfo).port)}${path}`)
}

/** The built page's server over a machine that holds our core, or none. */
function built(own: boolean): Promise<Server> {
  const machine = join(root, own ? 'with' : 'without')
  written(join(machine, 'site/data/cores/melonds-wasm.data'), 'published')
  const [page, site, saves, sources] = ['page', 'site', 'saves', 'sources'].map((folder) =>
    join(machine, folder),
  ) as [string, string, string, string]
  const core = join(machine, 'core.data')
  if (own) written(core, 'ours')
  placeOwnCore(page, core)
  const build = { bw2Json: join(machine, 'bw2.json'), routineJson: join(machine, 'routine.json') }
  const folders = { built: page, site, saves, sources, ...build }
  return startBuiltServer({ host: false, port: 0, live: false }, folders)
}

/** The dev server's mount alone, over `ownCore`. */
async function dev(ownCore: string): Promise<Server> {
  const mount = ownCoreMount(ownCore)
  const server = createServer((req, res) => {
    mount(req, res, () => res.end('passed on'))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return server
}

describe('our own core on the two servers', () => {
  it('answers it uncached, so a rebuilt core reaches a browser that ran the old one', async () => {
    const core = written(join(root, 'dev.data'), 'ours')
    for (const server of [await built(true), await dev(core)]) {
      const answer = await at(server, OWN_CORE_PATH)
      expect(answer.status).toBe(200)
      expect(answer.headers.get('cache-control')).toBe('no-store')
      expect(await answer.text()).toBe('ours')
    }
  })

  it('answers 404 where nobody built it, and nothing else in its place', async () => {
    for (const server of [await built(false), await dev(join(root, 'none.data'))])
      expect((await at(server, OWN_CORE_PATH)).status).toBe(404)
  })

  it('answers the published core whether ours is there or not', async () => {
    for (const own of [true, false]) {
      const answer = await at(await built(own), PUBLISHED)
      expect(await answer.text()).toBe('published')
    }
  })
})
