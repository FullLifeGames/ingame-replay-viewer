import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'

import { afterEach, describe, expect, it } from 'vitest'

import {
  fetchSteps,
  GUARD_FILE,
  SHOWDOWN_COMMIT,
  showdownConfig,
  showdownSpawn,
  startShowdown,
} from './live-server.ts'

/** The values a config file sets, read as the server reads it: a CommonJS module. */
function configOf(text: string): Record<string, unknown> {
  const exports: Record<string, unknown> = {}
  runInNewContext(text, { exports, module: { exports } })
  return exports
}

/**
 * A stand-in for the server's checkout: its start script forks one process that inherits the
 * command line and one that has only the environment, as the server's own processes do. The second
 * tries a host off the machine; then the script says it listens on the configured address.
 */
const STAND_IN = `
const { fork } = require('node:child_process')
const net = require('node:net')
const config = require('./config/config.js')
const [, , role] = process.argv
if (role === 'child') {
  net.connect(80, '192.0.2.1').on('error', () => process.exit(0))
} else if (role === 'sleeper') {
  setInterval(() => {}, 1000)
} else {
  const sleeper = fork(__filename, ['sleeper'])
  fork(__filename, ['child'], { execArgv: [] }).on('exit', () => {
    console.log('sleeper ' + sleeper.pid)
    console.log('Worker 1 now listening on ' + config.bindaddress + ':' + config.port)
  })
  setInterval(() => {}, 1000)
}
`

const folders: string[] = []
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

function standInCheckout(): string {
  const dir = mkdtempSync(join(tmpdir(), 'live-server-'))
  folders.push(dir)
  mkdirSync(join(dir, 'dist'))
  writeFileSync(join(dir, 'pokemon-showdown'), STAND_IN)
  return dir
}

const isRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

describe('the local Showdown server', () => {
  it('lets a guest in without a login server and listens on loopback alone', () => {
    expect(configOf(showdownConfig(5190))).toEqual({
      port: 5190,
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
    })
  })

  it('fetches the pinned commit and installs what the server runs on', () => {
    const lines = fetchSteps().map(({ command, args }) => [command, ...args].join(' '))
    expect(lines.slice(0, 3)).toEqual([
      'git init --quiet',
      `git fetch --depth 1 https://github.com/smogon/pokemon-showdown ${SHOWDOWN_COMMIT}`,
      'git checkout --quiet --detach FETCH_HEAD',
    ])
    expect(SHOWDOWN_COMMIT).toBe('992df22beea6b6338e2a3f939b4e1f00c7625109')
    const install = lines.find((line) => line.startsWith('npm ci'))
    expect(install).toBe('npm ci --omit=dev --ignore-scripts --no-audit --no-fund')
    expect(lines.at(-1)).toBe(`${process.execPath} --import ${GUARD_FILE} build`)
  })

  it('starts with the guard in every process', () => {
    const { command, args, env } = showdownSpawn(5190, { NODE_OPTIONS: '--no-warnings' })
    expect(command).toBe(process.execPath)
    expect(args).toEqual([
      '--import',
      GUARD_FILE,
      'pokemon-showdown',
      'start',
      '--skip-build',
      '5190',
    ])
    expect(env.NODE_OPTIONS).toBe(`--no-warnings --import "${GUARD_FILE}"`)
  })

  it('refuses a host off the machine in a process the server starts, and ends them all', async () => {
    const lines: string[] = []
    const server = startShowdown({
      port: 5190,
      dir: standInCheckout(),
      log: (line) => lines.push(line),
    })
    await server.ready
    const sleeper = Number(lines.find((line) => line.startsWith('sleeper '))?.slice(8))
    expect(isRunning(sleeper)).toBe(true)
    await server.stop()
    expect(isRunning(sleeper)).toBe(false)
    expect(server.refused()).toEqual(['live-guard: refused 192.0.2.1:80'])
  }, 20_000)

  it('says the server ended before it listened', async () => {
    const dir = standInCheckout()
    writeFileSync(join(dir, 'pokemon-showdown'), 'process.exit(4)')
    await expect(startShowdown({ port: 5190, dir }).ready).rejects.toThrow(/ended with 4/)
  })

  it('asks for the fetch when the checkout is missing', () => {
    expect(() => startShowdown({ port: 5190, dir: join(tmpdir(), 'live-server-none') })).toThrow(
      /live-server\.ts --fetch/,
    )
  })
})
