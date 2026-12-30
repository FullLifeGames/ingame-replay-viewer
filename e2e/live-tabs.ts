// Two tabs for the live add-on's e2e (#178): our stand-in for Showdown's client on one origin, our
// live page on another, both with our pages' cross-origin isolation. The script manager's stand-in
// gives both tabs the five functions the add-on asks for, over one store in the test process, and
// runs the built script at the document's start, as Violentmonkey does. Every request off the two
// origins is aborted and listed, and every websocket but the ones a spec names: the add-on opens no
// connection, and the practice battle's Showdown tab opens its own socket to Showdown alone.
import { createServer, type Server, type ServerResponse } from 'node:http'

import type {
  Browser,
  BrowserContext,
  BrowserContextOptions,
  Disposable,
  Page,
} from '@playwright/test'

import { ISOLATION } from '../scripts/gen5-files.ts'

/** The stand-in for Showdown and our live page; 5184 and 5185 belong to the practice battle. */
export const TAB_PORTS = { showdown: 5186, page: 5187 }

export type ClientKind = 'old' | 'new' | 'none'

/** The object each client offers: `app` in the old one, `PS` in the new one. */
export const CLIENT_OBJECT = { old: 'app', new: 'PS' } as const

/** A client that records what it receives and sends, as the stand-in's records. */
const CLIENT = (name: string) => `
const records = { received: [], sent: [] }
const client = {
  receive(text) { records.received.push(text) },
  send(text, room) { records.sent.push([text, room]) },
}
records.own = client.receive
globalThis.standIn = records
globalThis.${name} = client
`

const page = (head: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>Stand-in</title>${head}</head><body></body></html>`

/**
 * The old client creates `app` in an inline script, the new one `PS` in a deferred one. `none`
 * loads the new client's script under Showdown's own name, and that script sets no object: a client
 * that Showdown changed. Each answers at the home page and at a battle's address.
 */
const STAND_IN: Record<ClientKind, string> = {
  old: page(`<script>${CLIENT(CLIENT_OBJECT.old)}</script>`),
  new: page('<script defer src="/client-new.js"></script>'),
  none: page('<script defer src="/js/client-main.js"></script>'),
}

const LIVE_PAGE = page('<meta name="irv-live-page">')

function answer(response: ServerResponse, type: string, body: string): void {
  response.writeHead(200, { ...ISOLATION, 'Content-Type': type, 'Cache-Control': 'no-store' })
  response.end(body)
}

function standInServer(): Server {
  return createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    const kind = url.searchParams.get('client') as ClientKind | null
    const client = url.pathname === '/' || url.pathname.startsWith('/battle-')
    if (client && kind !== null && kind in STAND_IN) {
      answer(response, 'text/html', STAND_IN[kind])
    } else if (url.pathname === '/client-new.js') {
      answer(response, 'text/javascript', CLIENT(CLIENT_OBJECT.new))
    } else if (url.pathname === '/js/client-main.js') {
      answer(response, 'text/javascript', '')
    } else {
      response.writeHead(404, ISOLATION).end()
    }
  })
}

function pageServer(): Server {
  return createServer((request, response) => {
    if (request.url === '/live/') answer(response, 'text/html', LIVE_PAGE)
    else response.writeHead(404, ISOLATION).end()
  })
}

const listen = (server: Server, port: number) =>
  new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })

/** Starts both servers on loopback; `close` ends them. */
export async function startTabServers() {
  const servers = [standInServer(), pageServer()]
  await listen(servers[0] as Server, TAB_PORTS.showdown)
  await listen(servers[1] as Server, TAB_PORTS.page)
  return {
    showdown: `http://127.0.0.1:${String(TAB_PORTS.showdown)}`,
    page: `http://127.0.0.1:${String(TAB_PORTS.page)}`,
    close: () =>
      Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve)))),
  }
}

type Change = (key: string, old: unknown, value: unknown, remote: boolean) => void

/** What the manager's stand-in sets on the page's window; the e2e compiles without the DOM. */
interface ManagerScope {
  GM_getValue(key: string): unknown
  GM_setValue(key: string, value: unknown): void
  GM_deleteValue(key: string): void
  GM_addValueChangeListener(key: string, listener: Change): number
  unsafeWindow: unknown
  /** Set by a spec: the next writes fail, as a full store would. */
  irvStoreFull?: boolean
  irvChanged(key: string, value: unknown, deleted: boolean): void
  irvSet(key: string, value: unknown, deleted: boolean): Promise<void>
}

/** Runs in the tab before its own scripts: the five functions over a copy of the store. */
function installManager(seed: Record<string, unknown>): void {
  const scope = globalThis as unknown as ManagerScope
  const values = new Map(Object.entries(seed))
  const listeners: { key: string; listener: Change }[] = []
  const put = (key: string, value: unknown, deleted: boolean, remote: boolean) => {
    const old = values.get(key)
    if (deleted) values.delete(key)
    else values.set(key, value)
    for (const each of listeners.filter((entry) => entry.key === key)) {
      each.listener(key, old, deleted ? undefined : value, remote)
    }
  }
  const write = (key: string, value: unknown, deleted: boolean) => {
    if (scope.irvStoreFull === true) throw new Error('the store is full')
    void scope.irvSet(key, value, deleted)
    put(key, value, deleted, false)
  }
  scope.GM_getValue = (key) => structuredClone(values.get(key))
  scope.GM_setValue = (key, value) => {
    write(key, structuredClone(value), false)
  }
  scope.GM_deleteValue = (key) => {
    write(key, undefined, true)
  }
  scope.GM_addValueChangeListener = (key, listener) => listeners.push({ key, listener })
  scope.unsafeWindow = scope
  scope.irvChanged = (key, value, deleted) => {
    put(key, value, deleted, true)
  }
}

/** A websocket the tabs may open: its address without the query, or a pattern for that address
 * (a socket whose path holds a server and session of its own, as SockJS's). */
export type SocketEntry = string | RegExp

/** Whether `sockets` allow the websocket at `url`. */
export function socketAllowed(sockets: readonly SocketEntry[], url: string): boolean {
  const address = url.split('?')[0] ?? ''
  return sockets.some((entry) =>
    typeof entry === 'string' ? entry === address : entry.test(address),
  )
}

/** Hands `refuse` every websocket a page of `context` opens off `sockets`: a socket a worker opens
 * escapes `routeWebSocket`, but its page still reports it. */
export function watchPageSockets(
  context: BrowserContext,
  sockets: readonly SocketEntry[],
  refuse: (url: string) => void,
): void {
  context.on('page', (tab) => {
    tab.on('websocket', (socket) => {
      if (!socketAllowed(sockets, socket.url())) refuse(socket.url())
    })
  })
}

/** Aborts and lists every request off `origins`, and lists and closes every websocket off `sockets`;
 * a socket the routing does not see is listed once its page reports it. */
async function guard(
  context: BrowserContext,
  origins: readonly string[],
  sockets: readonly SocketEntry[],
): Promise<string[]> {
  const aborted: string[] = []
  const refuse = (url: string) => {
    if (!aborted.includes(url)) aborted.push(url)
  }
  await context.route(
    (url) => !origins.includes(url.origin),
    (route) => {
      aborted.push(route.request().url())
      return route.abort('blockedbyclient')
    },
  )
  await context.routeWebSocket(
    (url) => !socketAllowed(sockets, url.href),
    (socket) => {
      refuse(socket.url())
      void socket.close()
    },
  )
  watchPageSockets(context, sockets, refuse)
  return aborted
}

/** One write to the store, in the order the tabs made them. */
export interface Write {
  readonly key: string
  readonly value: unknown
  readonly deleted: boolean
}

/** What a context's tabs may open beyond the origins, and the context's own options. */
export interface TabOptions {
  /** The websockets the tabs may open, by address without the query or by pattern. */
  readonly sockets?: readonly SocketEntry[]
  /** The context's options, such as the viewport a Gen 5 run sets. */
  readonly context?: BrowserContextOptions
}

/** Whether a write missed a tab that closed or went to its next page, which starts from the store. */
const isGone = (tab: Page, error: unknown): boolean =>
  tab.isClosed() || String(error).includes('Execution context was destroyed')

/**
 * Hands each write to the other tabs in the order the store took the writes, as Violentmonkey's
 * background page does. A write that a change provokes, such as a tab's take-over once another tab
 * closed, reaches a third tab after that change.
 */
function teller(errors: string[]) {
  const queues = new Map<Page, Promise<void>>()
  return (other: Page, change: readonly [string, unknown, boolean]): Promise<void> => {
    const tell = () =>
      other.evaluate(([key, value, deleted]) => {
        // A page still loading has no `irvChanged` yet: it starts from the store `install` gave it.
        const { irvChanged } = globalThis as unknown as Partial<ManagerScope>
        if (typeof irvChanged === 'function') irvChanged(key, value, deleted)
      }, change)
    const told = (queues.get(other) ?? Promise.resolve()).then(tell).catch((error: unknown) => {
      if (!isGone(other, error)) errors.push(String(error))
    })
    queues.set(other, told)
    return told
  }
}

/** The add-on in every window of `context` at one origin; a new `install` replaces the last one, for
 * the pages that load from then on. */
function everyWindow(context: BrowserContext, script: string) {
  let origin: string | undefined
  let scripts: readonly Disposable[] = []
  return {
    covers: (tab: Page) => origin !== undefined && new URL(tab.url()).origin === origin,
    install: async (seed: Record<string, unknown>, at = origin) => {
      for (const each of scripts) await each.dispose()
      const matched = `location.origin === ${JSON.stringify(at)}`
      scripts = [
        await context.addInitScript(installManager, seed),
        await context.addInitScript({ content: `if (${matched}) {\n${script}\n}` }),
      ]
      origin = at
    },
  }
}

/** The manager's stand-in for one browser context: its store, its tabs and the request guard. */
export async function openTabs(
  browser: Browser,
  script: string,
  origins: readonly string[],
  { sockets = [], context: options }: TabOptions = {},
) {
  const context = await browser.newContext(options)
  const aborted = await guard(context, origins, sockets)
  const store = new Map<string, unknown>()
  const writes: Write[] = []
  const errors: string[] = []
  const installed = new Map<Page, Disposable[]>()
  const tell = teller(errors)
  const lost = new Set<Page>()
  await context.exposeBinding(
    'irvSet',
    async ({ page: from }, key: string, value: unknown, deleted: boolean) => {
      if (lost.has(from)) return
      if (deleted) store.delete(key)
      else store.set(key, value)
      writes.push({ key, value, deleted })
      const others = context.pages().filter((each) => each !== from && !each.isClosed())
      await Promise.all(others.map((other) => tell(other, [key, value, deleted] as const)))
    },
  )
  const install = async (tab: Page) => {
    for (const each of installed.get(tab) ?? []) await each.dispose()
    const seed = Object.fromEntries(store)
    installed.set(tab, [
      await tab.addInitScript(installManager, seed),
      await tab.addInitScript({ content: script }),
    ])
  }
  const everywhere = everyWindow(context, script)
  return {
    context,
    store,
    writes,
    aborted,
    errors,
    /** A new tab with the manager and the script, at `url`; `watch` sees the tab before it loads. */
    open: async (url: string, watch?: (tab: Page) => void) => {
      const tab = await context.newPage()
      watch?.(tab)
      await install(tab)
      await tab.goto(url)
      return tab
    },
    /** From now on every window at `origin`, one a click opens included, has the manager and the
     * script, as the manager runs it on the pages it matches. Their store starts empty; after a
     * `reload` of one, a window that loads later starts with the store as it was at that reload. */
    everyWindowAt: (origin: string) => everywhere.install({}, origin),
    /** From now on the store loses every write of `tab`, as a manager may lose a closing tab's. */
    loseWrites: (tab: Page) => {
      lost.add(tab)
    },
    /** Reloads `tab` with the store as it is now, as the manager hands it to a new page. A window
     * that `everyWindowAt` covers has the add-on from there, so it gets no second one. */
    reload: async (tab: Page) => {
      if (everywhere.covers(tab)) await everywhere.install(Object.fromEntries(store))
      else await install(tab)
      await tab.reload()
    },
  }
}

export type Tabs = Awaited<ReturnType<typeof openTabs>>
