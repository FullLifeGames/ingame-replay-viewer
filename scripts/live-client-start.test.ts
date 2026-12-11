import { generateKeyPairSync } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { archiveName } from './gen5-manifest.ts'
import { CLIENT_SOURCE, SERVER_SOURCE } from './live-client.ts'
import { EDITS } from './live-client-edits.ts'
import { CLIENT_OUTPUTS } from './live-client-outputs.ts'
import { buildRecord, RECORD_FILE } from './live-client-record.ts'
import { startBuiltClient } from './live-client-serve.ts'

const folder = mkdtempSync(join(tmpdir(), 'live-client-start-'))
const servers: Server[] = []
afterAll(() => {
  for (const server of servers) {
    server.closeAllConnections()
    server.close()
  }
  rmSync(folder, { recursive: true, force: true })
})

/** Writes `text` to `path` inside the fixture folder, with its folders. */
function put(path: string, text: string): void {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), text)
}

const signInKey = generateKeyPairSync('rsa', { modulusLength: 1024 }).privateKey
const NOT_BUILT =
  "live-client: Showdown's client is not built: run node scripts/live-client.ts --fetch"

/** The client server's options for the checkout `client` inside the fixture folder. */
const optionsFor = (client: string) => ({
  host: false,
  port: 0,
  showdownPort: 9,
  checkout: join(folder, client),
  serverCheckout: join(folder, 'server'),
  sources: join(folder, 'sources'),
  signInKey,
  git: (...args: string[]) => (args[0] === 'status' ? '' : 'c0ffee'.padEnd(40, '0')),
})

put('server/LICENSE', 'MIT TEXT')
put(`sources/${archiveName(CLIENT_SOURCE)}`, 'CLIENT TAR')
put(`sources/${archiveName(SERVER_SOURCE)}`, 'SERVER TAR')
const RECORD = JSON.stringify(buildRecord(EDITS, { commit: 'c0ffee'.padEnd(40, '0') }))
for (const client of ['built', 'half', 'unrecorded']) {
  put(`${client}/LICENSE`, 'AGPL TEXT')
  for (const file of CLIENT_OUTPUTS) put(`${client}/${file}`, file)
  put(`${client}/${RECORD_FILE}`, RECORD)
}
rmSync(join(folder, 'half', CLIENT_OUTPUTS.at(-2) ?? ''))
rmSync(join(folder, 'unrecorded', RECORD_FILE))

describe('the start of Showdown’s client in live play', () => {
  it('says how to build the client and starts nothing when there is no checkout', async () => {
    const said: string[] = []
    expect(await startBuiltClient(optionsFor('none'), (line) => said.push(line))).toBeUndefined()
    expect(said).toEqual([NOT_BUILT])
  })

  it('takes a build that lacks an output for none', async () => {
    const said: string[] = []
    expect(await startBuiltClient(optionsFor('half'), (line) => said.push(line))).toBeUndefined()
    expect(said).toEqual([NOT_BUILT])
  })

  it('takes a build without the record of its edits for none', async () => {
    const said: string[] = []
    const options = optionsFor('unrecorded')
    expect(await startBuiltClient(options, (line) => said.push(line))).toBeUndefined()
    expect(said).toEqual([NOT_BUILT])
  })

  it('serves a whole build and says nothing', async () => {
    const said: string[] = []
    const server = await startBuiltClient(optionsFor('built'), (line) => said.push(line))
    expect(server).toBeDefined()
    if (server === undefined) return
    servers.push(server)
    const { port } = server.address() as AddressInfo
    const page = await fetch(`http://127.0.0.1:${String(port)}/`)
    expect(await page.text()).toBe(CLIENT_OUTPUTS[0])
    expect(said).toEqual([])
  })
})
