// Black 2 in the battle room over https (#248), in Chromium and Firefox with each of Showdown's
// clients: the proxy of the runs (scripts/live-https-proxy.ts) stands before Showdown's client and
// before our page server. The start page over https hands out the add-on from the https page server,
// your window logs in and dials `wss`, your friend's window stays on plain http, "Play in Black 2"
// frames our https page, and one turn picked with Showdown's own buttons reaches both logs. No game
// runs, so the run needs no dump. A failure says what stood in the windows instead. Two more runs
// (#260): the old client at `localhost`, which dials a socket of its own there, and the new client
// without its worker, whose connection then dials from the page, over https and over http.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test'

import { clientFlow } from '../scripts/gen5-live-practice-client.ts'
import type { RealClient } from '../scripts/gen5-live-practice-driver.ts'
import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { hasOpenssl, type HttpsProxy, startHttpsProxy } from '../scripts/live-https-proxy.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { packedTeams } from '../scripts/live-teams.ts'
import { ADDON_SCRIPT, LIVE_PAGE_PATH } from '../src/web/practice/live-names.ts'
import { forfeit } from './live-room-showdown.ts'
import {
  framePage,
  PORTS,
  type RoomStack,
  startRoomStack,
  stopRoomStack,
} from './live-room-stack.ts'
import {
  battle,
  bothWindows,
  FRIEND,
  named,
  onePc,
  SHOWDOWN_BUTTONS,
  type Windows,
  windowSocket,
} from './live-room-windows.ts'
import { socketAllowed, type Tabs } from './live-tabs.ts'

/** The proxy's ports before the page server and before Showdown's client. */
const TLS = { page: 5194, client: 5195 }
const PAGE = `https://127.0.0.1:${String(TLS.page)}`
/** Your window over https; your friend's stays on the client server's plain port. */
const AT = { you: `https://127.0.0.1:${String(TLS.client)}`, friend: FRIEND }
/** The same under the name `localhost`, as the start page then links your friend's window. */
const LOCAL = {
  you: `https://localhost:${String(TLS.client)}`,
  friend: `http://localhost:${String(PORTS.friend)}`,
}
/** Takes the worker of the new client away, so its connection dials from the page. */
const NO_WORKER = `if (window === window.top) {
  window.Worker = class {
    constructor() {
      throw new Error('no worker in this run')
    }
  }
}`
const ADDON_URL = `${PAGE}${LIVE_PAGE_PATH}${ADDON_SCRIPT}`
const STEP = { timeout: 60_000 }

test.skip(
  !existsSync(join(CLIENT_PATHS.server, 'dist')) || outputFaults(CLIENT_PATHS.client).length > 0,
  'no local Showdown server or client: node scripts/live-server.ts --fetch, then node scripts/live-client.ts --fetch',
)
// Under CI the proxy's own start fails instead.
test.skip(!hasOpenssl() && !process.env.CI, 'no openssl on this machine')

test.describe.configure({ timeout: 300_000 })

let stack: RoomStack
let proxy: HttpsProxy

test.beforeAll(async () => {
  test.setTimeout(300_000)
  stack = await startRoomStack({ also: [PAGE], alsoClient: [AT.you, LOCAL.you] })
  proxy = await startHttpsProxy([
    { port: TLS.page, target: PORTS.page },
    { port: TLS.client, target: PORTS.client },
  ])
})

test.afterAll(async () => {
  await proxy.close()
  await stopRoomStack(stack)
})

/** The add-on as the player gets it: by the link of the start page over https. */
async function addonFromStartPage(browser: Browser, at: Windows): Promise<string> {
  const context = await browser.newContext({ ignoreHTTPSErrors: true })
  try {
    const page = await context.newPage()
    await page.goto(`${at.you}/start`)
    const link = page.getByRole('link', { name: 'the add-on' })
    await expect(link, "the start page's link to the add-on").toHaveAttribute('href', ADDON_URL)
    const answer = await context.request.get(ADDON_URL)
    const script = await answer.text()
    expect(answer.status(), `the add-on at ${ADDON_URL}: ${script.slice(0, 300)}`).toBe(200)
    return script
  } finally {
    await context.close()
  }
}

/** What the windows did, kept for the sentence of a failure. */
function record(context: BrowserContext): string[] {
  const seen: string[] = []
  const say = (page: Page, what: string) => seen.push(`${new URL(page.url()).port}: ${what}`)
  context.on('page', (page) => {
    page.on('websocket', (socket) => {
      say(page, `socket ${socket.url()}`)
      socket.on('socketerror', (error) => say(page, `socket error ${error}`))
    })
    page.on('requestfailed', (request) => {
      say(page, `failed ${request.url()} ${request.failure()?.errorText ?? ''}`)
    })
    page.on('console', (message) => {
      if (message.type() === 'error') say(page, `console ${message.text()}`)
    })
  })
  return seen
}

/** Each window's address and the start of its text, or why it gave none. */
const windowsNow = (context: BrowserContext) =>
  Promise.all(
    context.pages().map(async (page) => {
      const text = await page
        .locator('body')
        .innerText({ timeout: 2000 })
        .catch((error: unknown) => String(error))
      return `${page.url()}: ${text.slice(0, 600)}`
    }),
  )

/** Runs `steps`; a failure's message gets what stood in the windows at that moment. */
async function telling(tabs: Tabs, seen: readonly string[], steps: () => Promise<void>) {
  try {
    await steps()
  } catch (error) {
    const state = {
      windows: await windowsNow(tabs.context),
      seen: seen.slice(-40),
      upgrades: proxy.upgrades.slice(-10),
      aborted: tabs.aborted,
      refused: stack.live.showdown.refused(),
    }
    const words = error instanceof Error ? error.message : String(error)
    throw new Error(`${words}\nAt the fault: ${JSON.stringify(state, undefined, 1)}`, {
      cause: error,
    })
  }
}

/** Your window over https with its socket, and your friend's over http. */
async function theWindows(tabs: Tabs, client: RealClient, at: Windows) {
  const before = proxy.upgrades.length
  const { red, blue } = await bothWindows(tabs, undefined, at)
  await test.step('your window came over https and your friend’s over http, both named', async () => {
    expect(red.url(), 'your window').toBe(`${at.you}/`)
    expect(blue.url(), 'your friend’s window').toBe(`${at.friend}/`)
    await named(red, 'Red')
    await named(blue, 'Blue')
  })

  await test.step('your window dials wss at the proxy’s port', async () => {
    const taken = () =>
      proxy.upgrades
        .slice(before)
        .filter(({ port }) => port === TLS.client)
        .map(({ host, url }) => `wss://${String(host)}${url.split('?')[0] ?? ''}`)
    const wanted = windowSocket(client, at.you)
    await expect
      .poll(() => taken().filter((url) => socketAllowed([wanted], url)).length, {
        message: `a socket ${String(wanted)}, among ${JSON.stringify(proxy.upgrades)}`,
        ...STEP,
      })
      .toBeGreaterThan(0)
  })
  return { red, blue }
}

/** "Play in Black 2": the frame holds our https page, which took the port and asks for the file. */
async function theFrame(red: Page) {
  await test.step('the frame shows our https page and its prompt', async () => {
    await expect(red.locator('#irv-play'), 'the button').toHaveText('Play in Black 2', STEP)
    await red.locator('#irv-play').click()
    const iframe = red.locator('#irv-room iframe')
    await expect(iframe, 'the frame’s address').toHaveAttribute('src', framePage(PAGE), STEP)
    const game = red.frameLocator('#irv-room iframe')
    await expect(game.locator('#room-back'), 'the page took the port').toBeEnabled(STEP)
    await expect(game.locator('#room-pick'), 'the prompt for the game file').toBeVisible()
    await expect(game.locator('#room-file'), 'the prompt’s button').toBeVisible()
    const secure = await game
      .locator('html')
      .evaluate(() => (globalThis as unknown as { isSecureContext: boolean }).isSecureContext)
    expect(secure, 'the framed page is a secure context').toBe(true)
  })
}

/** Turn 1, each window's move with Showdown's own button; your frame gives the room back first. */
async function theTurn(client: RealClient, red: Page, blue: Page) {
  await test.step('one turn picked in both windows shows in both logs', async () => {
    await red.frameLocator('#irv-room iframe').locator('#room-back').click()
    const windows = [
      ['your window', red],
      ['your friend’s window', blue],
    ] as const
    for (const [whose, page] of windows) {
      const move = page.locator(SHOWDOWN_BUTTONS[client].move(1))
      await expect(move.first(), `the first move in ${whose}`).toBeVisible(STEP)
      await move.first().click()
    }
    const room = new URL(red.url()).pathname.slice(1)
    for (const [whose, page] of windows) {
      for (const line of ['|move|p1a', '|move|p2a', '|turn|2']) {
        await expect
          .poll(
            async () =>
              (await clientFlow(client).log(page, room)).filter((each) => each.startsWith(line))
                .length,
            { message: `${line} in the log of ${whose}, room ${room}`, ...STEP },
          )
          .toBeGreaterThan(0)
      }
    }
    await forfeit({ s: red, room, client })
  })
}

/** One turn over https with our page framed; `worker` false takes the new client's worker away. */
async function playsOverHttps(
  browser: Browser,
  { client, at, worker }: { client: RealClient; at: Windows; worker: boolean },
) {
  const script = await addonFromStartPage(browser, at)
  expect(script, 'the add-on matches your window over https').toContain(`${at.you}/*`)
  expect(script, 'the add-on knows our https page').toContain(`${PAGE}${LIVE_PAGE_PATH}`)
  const pc = { page: PAGE, script, at }
  const { tabs, errors } = await onePc(pc, browser, client, { ignoreHTTPSErrors: true })
  if (!worker) await tabs.context.addInitScript(NO_WORKER)
  const seen = record(tabs.context)
  const [team] = packedTeams()
  if (team === undefined) throw new Error('no sample team')

  await telling(tabs, seen, async () => {
    const { red, blue } = await theWindows(tabs, client, at)
    await test.step('the battle starts', async () => {
      await battle(client, red, blue, team)
    })
    await theFrame(red)
    await theTurn(client, red, blue)
    expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
    expect(tabs.aborted, 'requests and sockets off the list').toEqual([])
    expect([...tabs.errors, ...errors], 'errors of the pages').toEqual([])
  })
  await tabs.context.close()
}

for (const client of ['old', 'new'] as const) {
  test(`plays a turn of the ${client} client over https with our page framed`, async ({
    browser,
  }) => {
    await playsOverHttps(browser, { client, at: AT, worker: true })
  })
}

test('plays a turn of the old client over https at localhost', async ({ browser }) => {
  await playsOverHttps(browser, { client: 'old', at: LOCAL, worker: true })
})

test('plays a turn of the new client without its worker', async ({ browser }) => {
  await playsOverHttps(browser, { client: 'new', at: AT, worker: false })
})
