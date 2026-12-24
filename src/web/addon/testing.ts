// Fakes for the add-on's specs: the script manager's storage shared by two tabs, a window with the
// parts the add-on touches, a clock and a Showdown client. Names and the battle are invented.

import { requestLine } from '../../live/testing'
import type { Store } from './gm'
import { LIVE_PAGE_MARK, startPageHalf } from './page'
import type { Addon, ReadyState } from './page'
import { CLIENT_PAGE } from './client'
import type { Client } from './client'
import { startShowdownHalf } from './showdown'
import type { Clock } from './showdown'
import type { TabLocks } from './tab-lock'

export const ROOM = 'battle-gen5ou-1000000001'
export const OTHER = 'battle-gen5ou-1000000002'

/** A server text of `room`: its room line, then the message. */
export const inRoom = (body: string, room = ROOM): string => `>${room}\n${body}`

export const JOIN = [
  '|init|battle',
  '|title|Alice vs. Bob',
  '|j|☆Alice',
  '|j|☆Bob',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|start',
  '|switch|p1a: Tyranitar|Tyranitar, M|100/100',
  '|switch|p2a: Dragonite|Dragonite, M|300/300',
  '|turn|1',
].join('\n')
export const TURN = '|\n|move|p1a: Tyranitar|Splash|p1a: Tyranitar\n|-nothing\n|\n|turn|2'
/** The request whose ID is 7. */
export const MOVE = requestLine({ active: [{ moves: [{ move: 'Splash', id: 'splash' }] }] })

export interface FakeStore extends Store {
  /** Drops this tab's listeners, as a closed tab does. */
  close(): void
}

/** The manager's storage: a change in one tab wakes the listeners of every tab. */
export function sharedStore() {
  const values = new Map<string, unknown>()
  const listeners: {
    tab: object
    key: string
    listener: (value: unknown, remote: boolean) => void
  }[] = []
  const notify = (tab: object, key: string, value: unknown) => {
    for (const each of listeners.filter((entry) => entry.key === key)) {
      each.listener(value, each.tab !== tab)
    }
  }
  const tab = (): FakeStore => {
    const me = {}
    return {
      get: (key) => values.get(key),
      set: (key, value) => {
        values.set(key, structuredClone(value))
        notify(me, key, value)
      },
      remove: (key) => {
        values.delete(key)
        notify(me, key, undefined)
      },
      listen: (key, listener) => listeners.push({ tab: me, key, listener }),
      close: () => {
        listeners.splice(0, listeners.length, ...listeners.filter((entry) => entry.tab !== me))
      },
    }
  }
  return { values, tab }
}

/** The browser's locks as one origin's tabs share them: one tab holds a name, the next waits. */
export function sharedLocks() {
  interface Ask {
    readonly tab: object
    readonly name: string
    readonly run: () => unknown
    held: boolean
  }
  const asks: Ask[] = []
  const drop = (gone: (ask: Ask) => boolean) => {
    asks.splice(0, asks.length, ...asks.filter((ask) => !gone(ask)))
    for (const ask of asks) grant(ask)
  }
  /** Hands `ask` its lock once it is the first of its name, after the code that asked has ended. */
  const grant = (ask: Ask) => {
    if (ask.held || asks.find(({ name }) => name === ask.name) !== ask) return
    ask.held = true
    void Promise.resolve()
      .then(() => (asks.includes(ask) ? ask.run() : undefined))
      .catch(() => undefined)
      .then(() => {
        drop((each) => each === ask)
      })
  }
  const tab = (): TabLocks & { end(): void } => {
    const me = {}
    return {
      request: (name, run) => {
        const ask = { tab: me, name, run, held: false }
        asks.push(ask)
        grant(ask)
        return Promise.resolve()
      },
      /** The tab is gone: the browser frees what it held and forgets what it asked for. */
      end: () => {
        drop((ask) => ask.tab === me)
      },
    }
  }
  return { tab, held: () => asks.filter(({ held }) => held).map(({ name }) => name) }
}

/** A clock whose time moves only when a spec moves it. */
export class FakeClock implements Clock {
  time = 1_800_000_000_000
  private readonly timers: { ms: number; next: number; tick: () => void; stopped: boolean }[] = []

  now = (): number => this.time

  every(ms: number, tick: () => void): () => void {
    const timer = { ms, next: this.time + ms, tick, stopped: false }
    this.timers.push(timer)
    return () => {
      timer.stopped = true
    }
  }

  /** The timers that still run. */
  get running(): number {
    return this.timers.filter(({ stopped }) => !stopped).length
  }

  advance(ms: number): void {
    const end = this.time + ms
    for (;;) {
      const due = this.timers
        .filter(({ stopped, next }) => !stopped && next <= end)
        .sort((a, b) => a.next - b.next)[0]
      if (due === undefined) break
      this.time = due.next
      due.next += due.ms
      due.tick()
    }
    this.time = end
  }
}

type Listener = (event: { readonly persisted: boolean }) => void

interface FakeDocument {
  readyState: ReadyState
  readonly contentType: string
  querySelector(selectors: string): unknown
}

/** A window with the parts both halves and the add-on's start touch. */
export class FakeWindow {
  app?: unknown
  PS?: unknown
  irvAddon?: Addon
  /** The browser's locks; none, as on a page over plain http, unless a spec sets them. */
  navigator?: { readonly locks?: TabLocks }
  readonly events: string[] = []
  readonly document: FakeDocument
  readonly location: { readonly pathname: string }
  private readonly listeners: { type: string; listener: Listener }[] = []

  constructor({
    mark = false,
    readyState = 'complete',
    path = '/',
    contentType = 'text/html',
    clientPage = !mark,
  }: {
    mark?: boolean
    readyState?: ReadyState
    path?: string
    contentType?: string
    /** Whether the page loads Showdown's client, as its own pages do; else a page with our mark. */
    clientPage?: boolean
  } = {}) {
    const found = (selectors: string) =>
      (mark && selectors === LIVE_PAGE_MARK) || (clientPage && selectors === CLIENT_PAGE)
    this.document = {
      readyState,
      contentType,
      querySelector: (selectors) => (found(selectors) ? {} : null),
    }
    this.location = { pathname: path }
  }

  addEventListener(type: string, listener: Listener): void {
    this.listeners.push({ type, listener })
  }

  dispatchEvent(event: Event): boolean {
    this.events.push(event.type)
    return true
  }

  /** Fires `type`; `DOMContentLoaded` makes the document interactive first, as a browser does. */
  fire(type: string, persisted = false): void {
    if (type === 'DOMContentLoaded') this.document.readyState = 'interactive'
    for (const each of this.listeners.filter((entry) => entry.type === type)) {
      each.listener({ persisted })
    }
  }
}

interface Call {
  readonly self: unknown
  readonly args: readonly unknown[]
}

/** A Showdown client that records what it receives and sends, and `this` of each call. */
export function fakeClient() {
  const received: Call[] = []
  const sent: Call[] = []
  const client: Client = {
    receive: function (this: unknown, ...args: unknown[]): unknown {
      received.push({ self: this, args })
      return 'handled'
    },
    send: function (this: unknown, ...args: unknown[]): void {
      sent.push({ self: this, args })
    },
  }
  return { client, received, sent }
}

/** The page half's API, or a failed spec. */
export function addonOf(win: FakeWindow): Addon {
  if (win.irvAddon === undefined) throw new Error('the page half set no irvAddon')
  return win.irvAddon
}

/** One more Showdown tab on the store and clock of `liveTabs`, with the old client, the ID `tab` and
 * the browser's `navigator`, if it has one. */
export function anotherTab(
  { shared, clock }: { shared: ReturnType<typeof sharedStore>; clock: FakeClock },
  tab: string,
  navigator?: FakeWindow['navigator'],
) {
  const window = new FakeWindow()
  if (navigator !== undefined) window.navigator = navigator
  const fake = fakeClient()
  window.app = fake.client
  const store = shared.tab()
  startShowdownHalf(window, store, clock, tab)
  const receive = (...texts: string[]) => {
    for (const text of texts) fake.client.receive(text)
  }
  return { ...fake, window, store, receive }
}

/** A Showdown tab with the old client and our page, sharing one store. */
export function liveTabs() {
  const shared = sharedStore()
  const clock = new FakeClock()
  const showdown = new FakeWindow()
  const fake = fakeClient()
  showdown.app = fake.client
  const showdownStore = shared.tab()
  startShowdownHalf(showdown, showdownStore, clock, 'first')
  const page = new FakeWindow({ mark: true })
  startPageHalf(page, shared.tab(), clock.now)
  /** The client's own `receive` as the page calls it, with the add-on's wrapper on it. */
  const receive = (...texts: string[]) => {
    for (const text of texts) fake.client.receive(text)
  }
  return { ...fake, shared, clock, showdown, showdownStore, addon: addonOf(page), receive }
}

/** Resolves once what went into any port of this process before has arrived, and its answers. */
export async function portsQuiet(): Promise<void> {
  const { port1, port2 } = new MessageChannel()
  for (let round = 0; round < 3; round += 1) {
    await new Promise((resolve) => {
      port2.addEventListener('message', resolve, { once: true })
      port2.start()
      port1.postMessage(round)
    })
  }
  port1.close()
  port2.close()
}
