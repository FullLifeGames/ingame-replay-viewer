// Does the browser guard see a worker's request (#196, R49)? A characterization, not a fix: it
// pins what Playwright does, so the record does not rest on reading its bundle. The page of
// `openTabs` (e2e/live-tabs.ts) lists every request off its origins and aborts it. Here the page
// starts a dedicated worker, and the worker asks a second local server, off the list, for an
// address. The guard lists the address and the server sees no hit. A service worker's request is
// listed and aborted the same way. Our pages register neither kind (the doc says so).
// Ports 5186 for the page and 5187 for the server off the list.
import { createServer, type Server } from 'node:http'

import { expect, test } from '@playwright/test'

import { openTabs } from './live-tabs.ts'

const PORTS = { page: 5186, off: 5187 }
const PAGE = `http://127.0.0.1:${String(PORTS.page)}`
const OFF = `http://127.0.0.1:${String(PORTS.off)}`

/** The worker's script: it asks the server off the list once, with no CORS check to wait for. */
const WORKER = `fetch('${OFF}/from-worker', { mode: 'no-cors' }).then(
  () => postMessage('answered'),
  () => postMessage('refused'),
)`

/** The service worker's script: it asks for the same address when the page tells it to. */
const SERVICE = `self.addEventListener('message', (event) => {
  fetch('${OFF}/from-service', { mode: 'no-cors' }).finally(() => event.source.postMessage('done'))
})`

const HOME = `<!doctype html><title>guard</title><script>
globalThis.reports = []
const worker = new Worker('/worker.js')
worker.onmessage = (event) => reports.push('worker ' + event.data)
globalThis.startService = async () => {
  await navigator.serviceWorker.register('/service.js')
  const ready = await navigator.serviceWorker.ready
  navigator.serviceWorker.onmessage = (event) => reports.push('service ' + event.data)
  ready.active.postMessage('go')
}
</script>`

const hits: string[] = []
const servers: Server[] = []

const serve = (port: number, handle: (url: string) => [string, string]) =>
  new Promise<void>((resolve, reject) => {
    const server = createServer((request, response) => {
      const [type, body] = handle(request.url ?? '/')
      response.writeHead(200, { 'Content-Type': type }).end(body)
    })
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
    servers.push(server)
  })

test.beforeAll(async () => {
  const files: Record<string, [string, string]> = {
    '/': ['text/html', HOME],
    '/worker.js': ['text/javascript', WORKER],
    '/service.js': ['text/javascript', SERVICE],
  }
  await serve(PORTS.page, (url) => files[url] ?? ['text/plain', ''])
  await serve(PORTS.off, (url) => {
    hits.push(url)
    return ['text/plain', 'hit']
  })
})

test.afterAll(async () => {
  for (const server of servers) {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})

test('the guard lists and aborts a dedicated worker’s request', async ({ browser }) => {
  hits.length = 0
  const tabs = await openTabs(browser, '', [PAGE])
  const tab = await tabs.open(`${PAGE}/`)
  await expect
    .poll(() => tab.evaluate(() => (globalThis as unknown as { reports: string[] }).reports))
    .toEqual(['worker refused'])
  expect(tabs.aborted).toContain(`${OFF}/from-worker`)
  expect(hits).toEqual([])
  process.stdout.write(
    `live-guard-worker: dedicated worker, aborted ${JSON.stringify(tabs.aborted)}, ${String(hits.length)} hits\n`,
  )
  await tabs.context.close()
})

test('the guard lists and aborts a service worker’s request too', async ({ browser }) => {
  hits.length = 0
  const tabs = await openTabs(browser, '', [PAGE])
  const tab = await tabs.open(`${PAGE}/`)
  await tab.evaluate(() =>
    (globalThis as unknown as { startService(): Promise<void> }).startService(),
  )
  await expect
    .poll(() => tab.evaluate(() => (globalThis as unknown as { reports: string[] }).reports))
    .toContain('service done')
  process.stdout.write(
    `live-guard-worker: service worker, aborted ${JSON.stringify(tabs.aborted)}, hits ${JSON.stringify(hits)}\n`,
  )
  expect(tabs.aborted).toContain(`${OFF}/from-service`)
  expect(hits).toEqual([])
  await tabs.context.close()
})
