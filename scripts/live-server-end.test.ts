// The end of the local Showdown server when its parent ends (#230), with a stand-in for its
// checkout: a signal of a terminal stops it, and a parent that ends without a word takes the whole
// group with it through the lifeline (scripts/live-lifeline.ts). A spec ends only the processes it
// started, by their PIDs.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

import { afterEach, describe, expect, it } from 'vitest'

import { SHOWDOWN_COMMIT } from './live-server.ts'

/**
 * A stand-in that listens on its port, forks a process as Showdown does (with the parent's execArgv
 * and an IPC channel) and writes on. A failed write goes to a log and to stderr, as the server's
 * crash logger does, so a server whose reader is gone fills the log without end.
 */
const STAND_IN = `
const { fork } = require('node:child_process')
const fs = require('node:fs')
const net = require('node:net')
const config = require('./config/config.js')
if (process.argv[2] === 'worker') {
  process.on('message', (text) => process.send(text))
  setInterval(() => {}, 1000)
} else {
  process.on('uncaughtException', (error) => {
    fs.appendFileSync('crash.log', String(error.stack) + '\\n')
    process.stderr.write(String(error) + '\\n')
  })
  const worker = fork(__filename, ['worker'])
  worker.once('message', () => {
    net.createServer().listen(config.port, config.bindaddress, () => {
      console.log('pids ' + process.pid + ' ' + worker.pid)
      console.log('Worker 1 now listening on ' + config.bindaddress + ':' + config.port)
      setInterval(() => process.stdout.write('tick\\n'), 5)
    })
  })
  worker.send('hello')
}
`

const folders: string[] = []
const started: ChildProcess[] = []
/** The PIDs of the stand-in's processes, which a red run leaves behind. */
const leftovers: number[] = []

const isRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

afterEach(() => {
  for (const child of started.splice(0)) child.kill('SIGKILL')
  for (const pid of leftovers.splice(0)) if (isRunning(pid)) process.kill(pid, 'SIGKILL')
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

/** A free port of this spec's own. */
const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      probe.close(() => {
        resolve(typeof address === 'object' && address !== null ? address.port : 0)
      })
    })
  })

const isFree = (port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
    probe.once('error', () => {
      resolve(false)
    })
    probe.listen(port, '127.0.0.1', () => {
      probe.close(() => {
        resolve(true)
      })
    })
  })

/** Resolves once `found` holds, or fails after `ms`. */
async function until(found: () => boolean | Promise<boolean>, ms: number, what: string) {
  const end = Date.now() + ms
  while (!(await found())) {
    if (Date.now() > end) throw new Error(`${what} after ${String(ms)} ms`)
    await delay(20)
  }
}

/** A fetched checkout's stand-in in a folder of its own. */
function checkout(): string {
  const parent = mkdtempSync(join(tmpdir(), 'live-server-end-'))
  folders.push(parent)
  const dir = join(parent, 'server')
  mkdirSync(join(dir, 'dist'), { recursive: true })
  mkdirSync(join(dir, '.git'))
  writeFileSync(join(dir, '.git', 'HEAD'), `${SHOWDOWN_COMMIT}\n`)
  writeFileSync(join(dir, 'pokemon-showdown'), STAND_IN)
  return dir
}

/** A process that serves the stand-in as `--start` does, once it listens. */
async function serving() {
  const dir = checkout()
  const port = await freePort()
  const module = pathToFileURL(join(import.meta.dirname, 'live-server.ts')).href
  const script = `import { serve } from '${module}'; await serve(${String(port)}, ${JSON.stringify(dir)})`
  const parent = spawn(process.execPath, ['--input-type=module', '-e', script], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  started.push(parent)
  const lines: string[] = []
  createInterface({ input: parent.stdout }).on('line', (line) => lines.push(line))
  parent.stderr.resume()
  const ended = new Promise<number | string | null>((resolve) => {
    parent.on('exit', (code, signal) => {
      resolve(signal ?? code)
    })
  })
  await until(
    () => lines.some((line) => line.startsWith('live-server: Showdown listens')),
    15_000,
    'no server',
  )
  const pids =
    lines
      .find((line) => line.startsWith('pids '))
      ?.split(' ')
      .slice(1)
      .map(Number) ?? []
  leftovers.push(...pids)
  const log = join(`${dir}-${String(port)}`, 'crash.log')
  return { parent, ended, lines, pids, port, log }
}

/** Nothing of the server is left: no process, its port free, its log small. */
async function gone({ pids, port, log }: { pids: number[]; port: number; log: string }) {
  expect(pids).toHaveLength(2)
  await until(() => !pids.some(isRunning), 5_000, 'the server still runs')
  await until(() => isFree(port), 5_000, 'its port is taken')
  await delay(200)
  expect(existsSync(log) ? statSync(log).size : 0).toBeLessThan(100_000)
}

describe('the local Showdown server’s end', () => {
  it.each(['SIGINT', 'SIGTERM', 'SIGHUP'] as const)(
    'stops the server on %s and says so',
    async (signal) => {
      const server = await serving()
      server.parent.kill(signal)
      expect(await server.ended).toBe(0)
      expect(server.lines).toContain('live-server: stopped; the guard refused 0')
      await gone(server)
    },
    30_000,
  )

  it('ends every process of a server whose parent is killed', async () => {
    const server = await serving()
    server.parent.kill('SIGKILL')
    await server.ended
    await gone(server)
  }, 30_000)

  // Scene: the parent lives, but its end of the server's output is closed.
  it('ends the leader once nobody reads its output', async () => {
    const lifeline = join(import.meta.dirname, 'live-lifeline.ts')
    const script = "setInterval(() => process.stdout.write('tick\\n'), 5)"
    const leader = spawn(process.execPath, ['--import', lifeline, '-e', script], {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
    })
    started.push(leader)
    const ended = new Promise<string | null>((resolve) => {
      leader.on('exit', (_code, signal) => {
        resolve(signal)
      })
    })
    await new Promise((resolve) => leader.stdout?.once('data', resolve))
    leader.stdout?.destroy()
    expect(await ended).toBe('SIGKILL')
  }, 15_000)
})
