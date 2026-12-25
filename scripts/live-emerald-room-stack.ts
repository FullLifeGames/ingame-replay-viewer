// The servers behind the run with the real Emerald in Showdown's battle room (#248): Showdown, its
// client at both windows' addresses and the page server with the built Emerald page, on the ports of
// the room's browser tests (e2e/live-room-stack.ts, whose stack serves Black 2). With https the
// proxy of the runs (live-https-proxy.ts) stands before Showdown's client and before our page
// server, so your window and our page are https addresses; your friend's window stays on http.
import type { Browser } from '@playwright/test'

import { PORTS, stopRoomStack } from '../e2e/live-room-stack.ts'
import { FRIEND, type Windows, YOU } from '../e2e/live-room-windows.ts'
import { ADDON_SCRIPT, LIVE_PAGE_PATH } from '../src/web/practice/live-names.ts'
import { startBuiltServer } from './gen5-built.ts'
import { log } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { prepareEmerald } from './live-emerald-build.ts'
import { emeraldFolders } from './live-emerald-files.ts'
import { startHttpsProxy } from './live-https-proxy.ts'
import { buildLivePages, type Live, LIVE_FOLDERS, startLive } from './live-serve.ts'

/** The proxy's ports before the page server and before Showdown's client. */
const TLS = { page: 5194, client: 5195 }

export interface EmeraldStack {
  readonly live: Live
  /** The page server's origin as the windows reach it. */
  readonly page: string
  readonly at: Windows
  stop(): Promise<void>
}

/** Where the windows reach our page and Showdown's client. */
function addresses(https: boolean): { page: string; at: Windows } {
  if (!https) {
    return { page: `http://127.0.0.1:${String(PORTS.page)}`, at: { you: YOU, friend: FRIEND } }
  }
  return {
    page: `https://127.0.0.1:${String(TLS.page)}`,
    at: { you: `https://127.0.0.1:${String(TLS.client)}`, friend: FRIEND },
  }
}

const startProxy = () =>
  startHttpsProxy([
    { port: TLS.page, target: PORTS.page },
    { port: TLS.client, target: PORTS.client },
  ])

export async function startEmeraldStack(seed: number, https: boolean): Promise<EmeraldStack> {
  const { page, at } = addresses(https)
  const folder = LIVE_FOLDERS.emeraldRun
  const emerald = emeraldFolders(folder)
  if (!(await prepareEmerald(emerald, log))) throw new Error('Emerald’s page is not served')
  await buildLivePages(folder)
  const proxy = https ? await startProxy() : undefined
  const also = https ? { also: [page], alsoClient: [at.you] } : {}
  const live = await startLive({ host: false, ports: PORTS, seed, folder, emerald, ...also })
  const options = { host: false, port: PORTS.page }
  const pages = await startBuiltServer(options, GEN5_PATHS, live.routes)
  const stop = async () => {
    await proxy?.close()
    await stopRoomStack({ live, pages })
  }
  return { live, page, at, stop }
}

/** The add-on as the player gets it: by the link of the start page at your window's address. */
export async function servedAddon(browser: Browser, { page, at }: EmeraldStack): Promise<string> {
  const context = await browser.newContext({ ignoreHTTPSErrors: true })
  try {
    const start = await context.newPage()
    await start.goto(`${at.you}/start`)
    const link = start.getByRole('link', { name: 'the add-on' })
    const href = await link.getAttribute('href')
    const wanted = `${page}${LIVE_PAGE_PATH}${ADDON_SCRIPT}`
    if (href !== wanted) throw new Error(`the start page links ${String(href)}, not ${wanted}`)
    const answer = await context.request.get(wanted)
    const script = await answer.text()
    if (answer.status() !== 200) throw new Error(`no add-on at ${wanted}: ${script.slice(0, 300)}`)
    return script
  } finally {
    await context.close()
  }
}
