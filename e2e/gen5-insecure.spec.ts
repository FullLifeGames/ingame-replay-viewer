// The Gen 5 page over plain HTTP under a name that is not localhost, where the browser gives no
// secure context and with it no SharedArrayBuffer (#185): the page offers no thread core, and a
// switch to it in the address runs the plain core with a sentence. Without the dump and without
// the emulator: the header is our own (zeros with the game's public code) and EmulatorJS's loader
// is blocked, so no game starts; one test answers it with a stand-in and covers the way to a turn
// (#223). Vite's dev server refuses the host name, so the built page serves it; it needs the pinned
// sources of the licences page.
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { expect, type Page, test } from '@playwright/test'

import { buildGen5Page, startBuiltServer } from '../scripts/gen5-built.ts'
import { fakeCore, pickDump } from './gen5-fake-core.ts'

const HOST = 'gen5.test'
const NEEDS_HTTPS = 'The thread core needs HTTPS. You run the plain core.'

let server: Server
let origin = ''
const errors: string[] = []

test.use({ launchOptions: { args: [`--host-resolver-rules=MAP ${HOST} 127.0.0.1`] } })

test.beforeAll(async () => {
  test.setTimeout(600_000)
  await buildGen5Page()
  server = await startBuiltServer({ host: false, port: 0, live: false })
  origin = `http://${HOST}:${String((server.address() as AddressInfo).port)}`
})

test.afterAll(() => {
  server.close()
  server.closeAllConnections()
})

test.afterEach(() => {
  expect(errors.splice(0)).toEqual([])
})

async function open(page: Page, query: string): Promise<void> {
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/emulatorjs/data/loader.js', (route) => route.abort())
  await page.goto(`${origin}/${query}`)
  // Without this the spec proves nothing.
  expect(await page.evaluate('isSecureContext')).toBe(false)
}

/** The core the page hands EmulatorJS once the dump is picked. */
async function threadsOfStart(page: Page): Promise<unknown> {
  await pickDump(page)
  await expect(page.locator('#status')).toContainText('Starting the emulator.')
  // The page fetches the core first (#266), then it sets what EmulatorJS reads.
  await page.waitForFunction('window.EJS_threads !== undefined')
  return page.evaluate('window.EJS_threads')
}

test('offers no thread core', async ({ page }) => {
  await open(page, '')
  await expect(page.locator('#core-line')).toHaveText('You run the plain core.')
  await expect(page.locator('#core-switch')).toHaveCount(0)
  expect(await threadsOfStart(page)).toBe(false)
})

test('runs the plain core when the address asks for the thread core', async ({ page }) => {
  await open(page, '?threads=1')
  await expect(page.locator('#core-line')).toHaveText(NEEDS_HTTPS)
  await expect(page.locator('#core-switch')).toHaveCount(0)
  expect(await page.evaluate('window.gen5.core()')).toBe('plain')
  expect(await threadsOfStart(page)).toBe(false)
})

test('builds the replay and covers the way to a turn', async ({ page }) => {
  await open(page, '')
  // The stand-in takes the blocked loader's place (#223).
  await fakeCore(page)
  await page.locator('#replay').selectOption('gen5ou-2718717830')
  await page.getByRole('spinbutton', { name: 'Turn' }).fill('12')
  await pickDump(page)
  await expect(page.locator('#status')).toHaveText(/^Running Gen 5 OU: .+ from turn 12\.$/)
  await expect(page.locator('#cover-words')).toHaveText('Going to turn 12')
})
