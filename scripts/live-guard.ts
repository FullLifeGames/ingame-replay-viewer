// The guard of the local Showdown server (#178): a preload that keeps a Node process on the machine.
// scripts/live-server.ts loads it with --import into the server and, through NODE_OPTIONS, into every
// process the server starts. A TCP connection, a name lookup, a DNS query or a UDP datagram to any
// host but loopback fails as a refused connection would, and one line `live-guard: refused
// <host>:<port>` goes to stderr. A DNS query passes only for a loopback name or address, asked of
// loopback servers alone. A Unix socket passes. Loading it twice installs it once.
import dgram from 'node:dgram'
import dns from 'node:dns'
import { syncBuiltinESMExports } from 'node:module'
import net from 'node:net'

/** Whether `host` names this machine: localhost, 127.0.0.0/8 or ::1, also as a mapped address. */
export function isLoopback(host: string): boolean {
  const bare = host.toLowerCase().replace(/^::ffff:/, '')
  if (bare === 'localhost' || bare === '::1') return true
  return net.isIPv4(bare) && bare.startsWith('127.')
}

/** Writes the refused line and returns the error the caller gets. */
function refusal(target: string, code: 'ECONNREFUSED' | 'ENOTFOUND'): Error {
  const text = `live-guard: refused ${target}`
  process.stderr.write(`${text}\n`)
  return Object.assign(new Error(text), { code })
}

interface Target {
  host: string
  port: unknown
}

/** The host and port of `Socket#connect`'s arguments in any of its forms; none for a Unix socket. */
function targetOf(args: readonly unknown[]): Target | undefined {
  const [first, second] = args
  if (Array.isArray(first)) return targetOf(first)
  if (typeof first === 'object' && first !== null) {
    const { host, port, path } = first as { host?: unknown; port?: unknown; path?: unknown }
    if (typeof path === 'string') return undefined
    return { host: typeof host === 'string' ? host : 'localhost', port }
  }
  if (typeof first === 'string' && !/^\d+$/.test(first)) return undefined
  return { host: typeof second === 'string' ? second : 'localhost', port: first }
}

type Method = (this: unknown, ...args: unknown[]) => unknown

/** Puts `wrap(original)` in place of the method `name` of `target`. */
function replace(target: object, name: string, wrap: (original: Method) => Method): void {
  const original: unknown = Reflect.get(target, name)
  if (typeof original !== 'function') throw new TypeError(`live-guard: no ${name} to guard`)
  Reflect.set(target, name, wrap(original as Method))
}

function guardSockets(): void {
  replace(
    net.Socket.prototype,
    'connect',
    (connect) =>
      function (this: unknown, ...args: unknown[]) {
        const target = targetOf(args)
        if (target === undefined || isLoopback(target.host))
          return Reflect.apply(connect, this, args)
        const error = refusal(`${target.host}:${String(target.port)}`, 'ECONNREFUSED')
        const socket = this as net.Socket
        process.nextTick(() => socket.destroy(error))
        return socket
      },
  )
}

/** Hands `error` to a node-style callback on the next tick, as a failed call would. */
function failLater(callback: unknown, error: Error): void {
  if (typeof callback === 'function') {
    process.nextTick(() => {
      Reflect.apply(callback, null, [error])
    })
  }
}

function guardLookups(): void {
  replace(
    dns,
    'lookup',
    (lookup) =>
      function (this: unknown, hostname: unknown, ...rest: unknown[]) {
        if (typeof hostname !== 'string' || isLoopback(hostname)) {
          return Reflect.apply(lookup, this, [hostname, ...rest])
        }
        failLater(rest.at(-1), refusal(`${hostname} (lookup)`, 'ENOTFOUND'))
        return undefined
      },
  )
  replace(
    dns.promises,
    'lookup',
    (lookup) =>
      function (this: unknown, hostname: unknown, ...rest: unknown[]) {
        return typeof hostname !== 'string' || isLoopback(hostname)
          ? Reflect.apply(lookup, this, [hostname, ...rest])
          : Promise.reject(refusal(`${hostname} (lookup)`, 'ENOTFOUND'))
      },
  )
}

/** Node's DNS queries beside `lookup`, by name or by address: each asks the resolver's servers. */
const QUERY = /^(?:resolve|reverse)/

/** The host of a server as `getServers` gives it: `192.0.2.1`, `192.0.2.1:53`, `[::1]:53` or `::1`. */
function serverHost(server: string): string {
  const bracketed = /^\[(.*)\]/.exec(server)?.[1]
  if (bracketed !== undefined) return bracketed
  return net.isIPv6(server) ? server : server.replace(/:\d+$/, '')
}

/** What a query asks off the machine: its name or address, or a server; none when it stays. */
function queryOff(subject: unknown, servers: readonly string[]): string | undefined {
  if (typeof subject === 'string' && !isLoopback(subject)) return `${subject} (query)`
  const server = servers.map(serverHost).find((host) => !isLoopback(host))
  return server === undefined ? undefined : `${server} (query)`
}

/** Guards every query of `target`; `serversOf` gives the servers a call with that `this` asks. */
function guardQueries(
  target: object,
  serversOf: (self: unknown) => readonly string[],
  promised: boolean,
): void {
  for (const name of Object.getOwnPropertyNames(target).filter((each) => QUERY.test(each))) {
    replace(
      target,
      name,
      (query) =>
        function (this: unknown, subject: unknown, ...rest: unknown[]) {
          const off = queryOff(subject, serversOf(this))
          if (off === undefined) return Reflect.apply(query, this, [subject, ...rest])
          const error = refusal(off, 'ECONNREFUSED')
          if (promised) return Promise.reject(error)
          failLater(rest.at(-1), error)
          return undefined
        },
    )
  }
}

function guardQueriesAll(): void {
  guardQueries(dns, () => dns.getServers(), false)
  guardQueries(dns.Resolver.prototype, (self) => (self as dns.Resolver).getServers(), false)
  guardQueries(dns.promises, () => dns.promises.getServers(), true)
  guardQueries(
    dns.promises.Resolver.prototype,
    (self) => (self as dns.promises.Resolver).getServers(),
    true,
  )
}

/** The address and port of `Socket#send`'s arguments; none when it sends to its connected peer. */
function datagramTarget(socket: dgram.Socket, args: readonly unknown[]): Target | undefined {
  const at = args.findIndex((arg, index) => index > 0 && typeof arg === 'string')
  if (at > 0) return { host: args[at] as string, port: args[at - 1] }
  try {
    const { address, port } = socket.remoteAddress()
    return { host: address, port }
  } catch {
    return undefined
  }
}

function guardDatagrams(): void {
  replace(
    dgram.Socket.prototype,
    'send',
    (send) =>
      function (this: unknown, ...args: unknown[]) {
        const socket = this as dgram.Socket
        const target = datagramTarget(socket, args)
        if (target === undefined || isLoopback(target.host)) return Reflect.apply(send, this, args)
        const error = refusal(`${target.host}:${String(target.port)}`, 'ECONNREFUSED')
        const callback = args.at(-1)
        process.nextTick(() => {
          if (typeof callback === 'function') Reflect.apply(callback, socket, [error])
          else socket.emit('error', error)
        })
        return undefined
      },
  )
}

const INSTALLED = Symbol.for('ingame-replay-viewer.live-guard')
const marks = globalThis as Record<symbol, unknown>
if (marks[INSTALLED] !== true) {
  marks[INSTALLED] = true
  guardSockets()
  guardLookups()
  guardQueriesAll()
  guardDatagrams()
  syncBuiltinESMExports()
}
