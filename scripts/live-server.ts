// The local Showdown server for live play (#178): the pinned pokemon-showdown, fetched, installed
// and built into .cache/showdown/server/ (out of the tracked tree), and started on loopback with
// guests let in without a login server. The server and every process it starts load the guard
// (scripts/live-guard.ts), which refuses any host off the machine. Each start makes a key pair in
// memory: the config names its public half, so a player that signs its name with the private half
// (scripts/live-opponent.ts) counts as registered and may chat in a battle, which no guest may on
// the pinned server. The private half never goes to the disk or into a log. A server on another
// port than 5190 runs from a copy of the checkout of its own, .cache/showdown/server-<port>/, since
// each start writes the config with its port: no start rewrites the config of another server (D9).
// Usage: node scripts/live-server.ts --fetch      fetch the pinned commit, install, build
//        node scripts/live-server.ts --start [--port N]   start it until Ctrl-C (port 5190)
import { execFileSync, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import type { KeyObject } from 'node:crypto'
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join, relative, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import type { Readable } from 'node:stream'
import { parseArgs } from 'node:util'

import { REPO_DIR } from './rom-paths.ts'

/** pokemon-showdown at 03.12.2026, the commit the design of #178 read. */
export const SHOWDOWN_COMMIT = '992df22beea6b6338e2a3f939b4e1f00c7625109'
export const SHOWDOWN_SOURCE = 'https://github.com/smogon/pokemon-showdown'

export const SHOWDOWN_PATHS = { server: join(REPO_DIR, '.cache', 'showdown', 'server') }
export const GUARD_FILE = join(import.meta.dirname, 'live-guard.ts')
const DEFAULT_PORT = 5190

/** How long the server may take to end after SIGTERM before the whole group gets SIGKILL. */
const STOP_MS = 10_000

/**
 * Merged over the server's config-example.js. noguestsecurity, nothrottle and noipchecks are what
 * the server's own --no-security sets; the login server is a closed port on loopback. No address
 * gets the console: a connection through our pipe (L4-2b) comes from loopback too. One process for
 * each of the four kinds a battle needs; the rest run inside the main process.
 */
const CONFIG = {
  bindaddress: '127.0.0.1',
  noguestsecurity: true,
  nothrottle: true,
  noipchecks: true,
  loginserver: 'http://127.0.0.1:9/',
  backdoor: false,
  consoleips: [],
  repl: false,
  watchconfig: false,
  autolockdown: false,
  reportjoins: false,
  subprocesses: {
    network: 1,
    simulator: 1,
    validator: 1,
    verifier: 1,
    localartemis: 0,
    remoteartemis: 0,
    battlesearch: 0,
    datasearch: 0,
    friends: 0,
    chatdb: 0,
    modlog: 0,
    pm: 0,
  },
}

/** How the server checks a signed name (server/verifier.ts at the pin); the player signs so. */
export const SIGN_IN_ALGORITHM = 'RSA-SHA256'

/** The server's config/config.js for `port`; with `publicKey`, a PEM, names signed with its
 * private half count as registered. */
export function showdownConfig(port: number, publicKey?: string): string {
  const key =
    publicKey === undefined
      ? {}
      : { loginserverpublickey: publicKey, loginserverkeyalgo: SIGN_IN_ALGORITHM }
  const lines = Object.entries({ port, ...CONFIG, ...key }).map(
    ([key, value]) => `exports.${key} = ${JSON.stringify(value)};`,
  )
  return `'use strict';\n// Written by scripts/live-server.ts.\n${lines.join('\n')}\n`
}

export interface Step {
  command: string
  args: string[]
  env?: NodeJS.ProcessEnv
}

/** `env` with the guard added to NODE_OPTIONS, so each Node process started from it loads the guard. */
export function guarded(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const options = [env.NODE_OPTIONS, `--import "${GUARD_FILE}"`].filter(Boolean).join(' ')
  return { ...env, NODE_OPTIONS: options }
}

/**
 * The fetch, in the checkout's folder. Not --omit=optional: esbuild's binary for the platform is an
 * optional package. The build runs with the guard; it needs no network once the install is done.
 */
export function fetchSteps(): Step[] {
  return [
    { command: 'git', args: ['init', '--quiet'] },
    { command: 'git', args: ['fetch', '--depth', '1', SHOWDOWN_SOURCE, SHOWDOWN_COMMIT] },
    { command: 'git', args: ['checkout', '--quiet', '--detach', 'FETCH_HEAD'] },
    { command: 'npm', args: ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'] },
    {
      command: process.execPath,
      args: ['--import', GUARD_FILE, 'build'],
      env: guarded(process.env),
    },
  ]
}

/** Runs `step` in `cwd` with its output passed through; resolves to the guard's refusals among
 * its error lines, and rejects, naming `name`, when it exits with a fault. */
export async function runStep(
  { command, args, env }: Step,
  cwd: string,
  name = 'live-server',
): Promise<string[]> {
  process.stdout.write(`${name}: ${[command, ...args].join(' ')}\n`)
  const child = spawn(command, args, {
    cwd,
    env: env ?? process.env,
    stdio: ['ignore', 'inherit', 'pipe'],
  })
  const refused: string[] = []
  eachLine(child.stderr, (line) => {
    process.stderr.write(`${line}\n`)
    if (line.startsWith('live-guard: refused ')) refused.push(line)
  })
  const code = await new Promise<number | string | null>((resolve, reject) => {
    child.once('error', reject)
    child.once('close', (exit, signal) => {
      resolve(exit ?? signal)
    })
  })
  if (code !== 0) throw new Error(`${name}: ${command} exited with ${String(code)}`)
  return refused
}

/** Fetches, checks, installs and builds the pinned server afresh. */
async function fetchShowdown(dir: string = SHOWDOWN_PATHS.server): Promise<void> {
  const started = Date.now()
  const refused: string[] = []
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(join(dir, 'config'), { recursive: true })
  const steps = fetchSteps()
  for (const step of steps.slice(0, 3)) await runStep(step, dir)
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim()
  if (head !== SHOWDOWN_COMMIT)
    throw new Error(`the checkout is at ${head}, not ${SHOWDOWN_COMMIT}`)
  for (const step of steps.slice(3, -1)) await runStep(step, dir)
  // The build copies config-example.js where no config is; ours goes there first.
  writeFileSync(join(dir, 'config', 'config.js'), showdownConfig(DEFAULT_PORT))
  for (const step of steps.slice(-1)) refused.push(...(await runStep(step, dir)))
  const seconds = ((Date.now() - started) / 1000).toFixed(1)
  process.stdout.write(`live-server: ${SHOWDOWN_COMMIT} built in ${dir} in ${seconds} s\n`)
  process.stdout.write(`live-server: the guard refused ${String(refused.length)}\n`)
}

/** The commit a checkout's detached HEAD names, or none. */
export function headOf(dir: string): string | undefined {
  try {
    return readFileSync(join(dir, '.git', 'HEAD'), 'utf8').trim()
  } catch {
    return undefined
  }
}

/** Whether `path` in the checkout `source` is a log file, which a copy leaves out. */
function isLogFile(source: string, path: string): boolean {
  const inside = relative(source, path)
  return inside.startsWith(`logs${sep}`) && !lstatSync(path).isDirectory()
}

/** Copies the checkout `source` to `target`: its log folders, not its logs. */
export function copyCheckout(source: string, target: string): void {
  const filter = (path: string) => !isLogFile(source, path)
  cpSync(source, target, { recursive: true, verbatimSymlinks: true, filter })
}

/**
 * The checkout a server on `port` runs from: the fetched one for the default port, else its copy
 * beside it, made afresh when missing or not at the pin. The copy keeps the log folders, not the
 * logs; it is built whole under another name first, so a copy cut short is never taken.
 */
function checkoutFor(source: string, port: number): string {
  if (port === DEFAULT_PORT) return source
  const copy = `${source}-${String(port)}`
  if (headOf(copy) === SHOWDOWN_COMMIT) return copy
  if (headOf(source) !== SHOWDOWN_COMMIT) {
    throw new Error(
      `the checkout ${source} is not at ${SHOWDOWN_COMMIT}: run node scripts/live-server.ts --fetch`,
    )
  }
  const part = `${copy}.part`
  for (const dir of [part, copy]) rmSync(dir, { recursive: true, force: true })
  copyCheckout(source, part)
  renameSync(part, copy)
  return copy
}

/**
 * Makes the server on `port` number its first battle room `firstBattle`: the server counts on from
 * the number in logs/lastbattle.txt of the checkout `dir`, which it reads once at its start. The
 * default port's server is the user's and keeps its own count.
 */
export function setFirstBattle(dir: string, port: number, firstBattle: number): void {
  if (port === DEFAULT_PORT) {
    throw new Error(`live-server: --room sets a copy's first battle, not on ${String(port)}`)
  }
  mkdirSync(join(dir, 'logs'), { recursive: true })
  writeFileSync(join(dir, 'logs', 'lastbattle.txt'), String(firstBattle - 1))
}

/** The server's start: Node with the guard, also in NODE_OPTIONS for the processes it forks. */
export function showdownSpawn(port: number, env: NodeJS.ProcessEnv = process.env): Required<Step> {
  return {
    command: process.execPath,
    args: ['--import', GUARD_FILE, 'pokemon-showdown', 'start', '--skip-build', String(port)],
    env: guarded(env),
  }
}

export interface ShowdownOptions {
  port: number
  /** The checkout; the fetched one by default. A port other than 5190 runs from its copy. */
  dir?: string
  /** Gets each line the server writes. */
  log?: (line: string) => void
  /** The number of the first battle room; on a port other than 5190 alone. */
  firstBattle?: number
}

export interface ShowdownServer {
  readonly pid: number
  /** The private half of this start's key, for a player's signed name; it never leaves memory. */
  readonly signInKey: KeyObject
  /** Resolves once the server listens; rejects if it ends first. */
  readonly ready: Promise<void>
  /** The guard's lines from every process of the server. Whole once `stop` resolved. */
  refused(): string[]
  /** Ends the server and every process it started, then resolves. */
  stop(): Promise<void>
}

function eachLine(stream: Readable | null, onLine: (line: string) => void): void {
  if (stream) createInterface({ input: stream, crlfDelay: Infinity }).on('line', onLine)
}

/** Sends `signal` to the server's process group: the server and the processes it forked. */
function signalGroup(child: ChildProcess, signal: NodeJS.Signals): void {
  try {
    if (child.pid !== undefined) process.kill(-child.pid, signal)
  } catch {
    // The group has ended.
  }
}

/** Whether a process of the group is left, one its new parent has not reaped yet included. */
function hasGroup(pgid: number): boolean {
  try {
    process.kill(-pgid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Ends the group: SIGTERM, then SIGKILL after STOP_MS. Resolves once every pipe of it closed and no
 * process of it is left.
 */
async function stopGroup(child: ChildProcess, closed: Promise<void>): Promise<void> {
  const kill = setTimeout(() => {
    signalGroup(child, 'SIGKILL')
  }, STOP_MS)
  signalGroup(child, 'SIGTERM')
  try {
    await closed
    const deadline = Date.now() + STOP_MS
    while (child.pid !== undefined && hasGroup(child.pid) && Date.now() < deadline) await delay(20)
  } finally {
    clearTimeout(kill)
  }
}

/** Starts the server on 127.0.0.1:`port` in a process group of its own. */
export function startShowdown({
  port,
  dir: source = SHOWDOWN_PATHS.server,
  log,
  firstBattle,
}: ShowdownOptions): ShowdownServer {
  if (!existsSync(join(source, 'dist'))) {
    throw new Error(`no Showdown build in ${source}: run node scripts/live-server.ts --fetch first`)
  }
  const dir = checkoutFor(source, port)
  if (firstBattle !== undefined) setFirstBattle(dir, port, firstBattle)
  mkdirSync(join(dir, 'config'), { recursive: true })
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const publicHalf = publicKey.export({ type: 'spki', format: 'pem' })
  writeFileSync(join(dir, 'config', 'config.js'), showdownConfig(port, publicHalf))
  const { command, args, env } = showdownSpawn(port)
  const child = spawn(command, args, {
    cwd: dir,
    env,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const refused: string[] = []
  const listening = new RegExp(`now listening on 127\\.0\\.0\\.1:${String(port)}\\b`)
  const ready = new Promise<void>((resolve, reject) => {
    eachLine(child.stdout, (line) => {
      log?.(line)
      if (listening.test(line)) resolve()
    })
    child.on('exit', (code, signal) => {
      reject(
        new Error(`the Showdown server ended with ${String(code ?? signal)} before it listened`),
      )
    })
    child.on('error', reject)
  })
  eachLine(child.stderr, (line) => {
    log?.(line)
    if (line.startsWith('live-guard: refused ')) refused.push(line)
  })
  ready.catch(() => undefined)
  const closed = new Promise<void>((resolve) => {
    child.on('close', () => {
      resolve()
    })
  })
  return {
    pid: child.pid ?? 0,
    signInKey: privateKey,
    ready,
    refused: () => [...refused],
    stop: () => stopGroup(child, closed),
  }
}

/** Starts the server and keeps it until Ctrl-C, then lists what the guard refused. */
async function serve(port: number): Promise<void> {
  const server = startShowdown({ port, log: (line) => process.stdout.write(`${line}\n`) })
  process.once('SIGINT', () => {
    void server.stop().then(() => {
      const refused = server.refused()
      process.stdout.write(`live-server: stopped; the guard refused ${String(refused.length)}\n`)
      for (const line of refused) process.stdout.write(`${line}\n`)
    })
  })
  await server.ready
  process.stdout.write(
    `live-server: Showdown listens on 127.0.0.1:${String(port)}; Ctrl-C ends it\n`,
  )
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { fetch: { type: 'boolean' }, start: { type: 'boolean' }, port: { type: 'string' } },
  })
  const port = Number(values.port ?? DEFAULT_PORT)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new RangeError(`--port takes a port from 1024 to 65535, not ${String(values.port)}`)
  }
  if (values.fetch) await fetchShowdown()
  if (values.start) await serve(port)
  if (values.fetch !== true && values.start !== true) {
    process.stderr.write('usage: node scripts/live-server.ts --fetch | --start [--port N]\n')
    process.exitCode = 2
  }
}

if (import.meta.main) await main()
