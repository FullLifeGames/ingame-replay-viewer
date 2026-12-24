// The Emerald live page where it cannot run (#230), in Chromium: the module's glue answers 404, the
// page comes without its isolation headers, and the page is opened by a name over plain http, where
// the browser gives no secure context. Each shows its line. The last two show no controls and need
// no dump. Vite's dev server refuses a host name of our own, so a proxy of the spec's hands the
// request on as one for localhost.
import { createServer, request as ask, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { expect, type Page, test } from '@playwright/test'

import { Gen9Game, setOf } from '../src/gen3/live-sim-testing.ts'
import { WASM_FILES } from '../src/web/wasm/files.ts'
import { emeraldTabs, PAGE } from './live-emerald-page.ts'
import { DUMP, missingForModule } from './wasm-hook.ts'

const HOST = 'emerald.test'
const DEV_SERVER = { host: 'localhost', port: 5178 }

const opened = emeraldTabs()
let proxy: Server
let origin = ''

test.use({ launchOptions: { args: [`--host-resolver-rules=MAP ${HOST} 127.0.0.1`] } })

test.beforeAll(async () => {
  proxy = createServer((from, to) => {
    const headers = { ...from.headers, host: `${DEV_SERVER.host}:${String(DEV_SERVER.port)}` }
    const onward = ask(
      { ...DEV_SERVER, path: from.url, method: from.method, headers },
      (answer) => {
        to.writeHead(answer.statusCode ?? 502, answer.headers)
        answer.pipe(to)
      },
    )
    onward.on('error', () => to.destroy())
    from.pipe(onward)
  })
  await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
  origin = `http://${HOST}:${String((proxy.address() as AddressInfo).port)}`
})

test.afterAll(() => {
  proxy.close()
  proxy.closeAllConnections()
})

/** The page shows `line` in place of its controls. */
async function showsOnly(page: Page, line: string): Promise<void> {
  await expect(page.locator('#environment-line')).toBeVisible()
  await expect(page.locator('#environment-line')).toHaveText(line)
  await expect(page.locator('#join')).toBeHidden()
  await expect(page.locator('#dump')).toBeHidden()
  await expect(page.locator('#screen')).toBeHidden()
}

// Scene: the server lost the module's glue, so the worker's import of it fails.
test('says so and gives Join back when the glue answers 404', async ({ browser }) => {
  test.skip(missingForModule().length > 0, 'no dump or build outputs')
  test.setTimeout(120_000)
  const game = new Gen9Game(
    { p1: [setOf('Mewtwo', ['Splash'])], p2: [setOf('Snorlax', ['Splash'])] },
    'gen9ou',
  )
  game.choose('team 1', 'team 1')
  const { page } = await opened(browser, game)
  let asked = 0
  await page.context().route(`**/${WASM_FILES.glue}`, (route) => {
    asked += 1
    return route.fulfill({ status: 404, contentType: 'text/plain', body: 'gone' })
  })
  await page.locator('#dump').setInputFiles(DUMP)
  await expect(page.locator('#status')).toHaveText(
    'The page could not load its game file irv-emerald.js. Reload the page. If it fails again, ' +
      'report it with the link below.',
    { timeout: 60_000 },
  )
  expect(asked).toBeGreaterThan(0)
  await expect(page.locator('#join')).toBeEnabled()
})

test('shows only its line without the isolation headers', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route(`**${PAGE}`, async (route) => {
    const response = await route.fetch()
    const headers = { ...response.headers() }
    delete headers['cross-origin-opener-policy']
    delete headers['cross-origin-embedder-policy']
    await route.fulfill({ response, headers })
  })
  await page.goto(PAGE)
  await showsOnly(
    page,
    'Your browser did not isolate this page, so the game cannot run. Reload the page. If it ' +
      'fails again, report it with the link below.',
  )
  expect(errors).toEqual([])
})

test('shows only its line by a name over plain http', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  // The dev server's hot reload socket, which the proxy does not carry.
  await page.routeWebSocket(/.*/, () => undefined)
  await page.goto(`${origin}${PAGE}`)
  // Without this the test proves nothing.
  expect(await page.evaluate('isSecureContext')).toBe(false)
  const secure = `${origin.replace('http:', 'https:')}${PAGE}`
  await showsOnly(page, `This page needs HTTPS. Open ${secure}.`)
  expect(errors).toEqual([])
})
