// The tab's own store: the relay's four values in a `Map`, mirrored over a `MessagePort` to one other
// end. It stands for the script manager's storage between the two halves of one tab, the Showdown
// half and the live page in a frame, so another tab on the manager's storage never mixes into it.
// As the manager does, a write wakes the writer's own listeners as not remote and the other end's as
// remote. Delivery over the port is later than the write.
//
// A connect sends the whole content once, and each end does this. Where both hold a value for one
// key, the Showdown end's value stands: the live page in the frame is the one that loads anew. A key
// written or removed since the connect keeps that write over the content, at either end.
//
// Past the connect each key has one writer, apart from removals: two ends that write one key at the
// same moment would each keep the other's value.

import { isRecord, RELAY_KEYS } from '../../live/relay'
import type { Store } from './gm'

/** The end of the port a store stands at. */
type End = 'showdown' | 'page'

/** The parts of a `MessagePort` the store uses. */
export interface Port {
  addEventListener(type: 'message', listener: (event: { readonly data: unknown }) => void): void
  removeEventListener(type: 'message', listener: (event: { readonly data: unknown }) => void): void
  postMessage(message: unknown): void
  start(): void
  close(): void
}

export interface PortStore extends Store {
  /** Mirrors the store over `port`, in place of the port before, which it closes. */
  connect(port: Port): void
  /** Closes the port and takes nothing more from it, also what already lies in it. */
  disconnect(): void
}

type Listener = (value: unknown, remote: boolean) => void

/** What goes over the port: the content at a connect, or one change; no `value` is a removal. */
type Entry = readonly [key: string, value: unknown]

interface Tab {
  readonly end: End
  readonly values: Map<string, unknown>
  readonly listeners: { readonly key: string; readonly listener: Listener }[]
  /** The keys written here since the connect. */
  readonly written: Set<string>
  drop?: (() => void) | undefined
  port?: Port | undefined
}

const KEYS: ReadonlySet<unknown> = new Set(Object.values(RELAY_KEYS))

/** Whether `value` has the shape of a relay value; which version it has, the relay judges. */
const isValue = (value: unknown): boolean =>
  isRecord(value) && !Array.isArray(value) && typeof value.version === 'number'

/** Keeps `value` under `key`, none for a removal, and tells the listeners. */
function apply(tab: Tab, key: string, value: unknown, remote: boolean): void {
  if (value === undefined) tab.values.delete(key)
  else tab.values.set(key, value)
  for (const each of tab.listeners.filter((entry) => entry.key === key)) {
    each.listener(value, remote)
  }
}

/** One entry of the content at a connect, taken unless this end's own value stands. */
function takeContent(tab: Tab, entry: unknown): void {
  if (!Array.isArray(entry)) return
  const [key, value] = entry as unknown[]
  if (typeof key !== 'string' || !KEYS.has(key) || !isValue(value)) return
  if (tab.written.has(key) || (tab.end === 'showdown' && tab.values.has(key))) return
  apply(tab, key, value, true)
}

/** A message of the other end; anything of another shape is dropped. */
function receive(tab: Tab, message: unknown): void {
  if (!isRecord(message)) return
  const { content, key, value } = message
  if (Array.isArray(content)) {
    for (const entry of content) takeContent(tab, entry)
  } else if (typeof key === 'string' && KEYS.has(key)) {
    if (value === undefined || isValue(value)) apply(tab, key, value, true)
  }
}

/** Ends the port, if there is one. */
function disconnect(tab: Tab): void {
  tab.drop?.()
  tab.drop = undefined
  tab.port = undefined
}

function connect(tab: Tab, port: Port): void {
  disconnect(tab)
  const listener = ({ data }: { readonly data: unknown }) => {
    receive(tab, data)
  }
  port.addEventListener('message', listener)
  tab.drop = () => {
    port.removeEventListener('message', listener)
    port.close()
  }
  tab.port = port
  tab.written.clear()
  const content: Entry[] = [...tab.values]
  port.postMessage({ content })
  port.start()
}

/** A write of this end: kept, told here and sent over. */
function write(tab: Tab, key: string, value: unknown): void {
  tab.written.add(key)
  tab.port?.postMessage({ key, value })
  apply(tab, key, value, false)
}

export function portStore(end: End): PortStore {
  const tab: Tab = { end, values: new Map(), listeners: [], written: new Set() }
  return {
    get: (key) => tab.values.get(key),
    set: (key, value) => {
      write(tab, key, structuredClone(value))
    },
    remove: (key) => {
      write(tab, key, undefined)
    },
    listen: (key, listener) => {
      tab.listeners.push({ key, listener })
    },
    connect: (port) => {
      connect(tab, port)
    },
    disconnect: () => {
      disconnect(tab)
    },
  }
}
