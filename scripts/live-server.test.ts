import { createPublicKey, createSign, createVerify } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect } from 'node:util'
import { runInNewContext } from 'node:vm'

import { afterEach, describe, expect, it } from 'vitest'

import {
  fetchSteps,
  GUARD_FILE,
  LIFELINE_FILE,
  runStep,
  setFirstBattle,
  SHOWDOWN_COMMIT,
  showdownConfig,
  showdownSpawn,
  startShowdown,
} from './live-server.ts'
import type { ShowdownOptions, ShowdownServer } from './live-server.ts'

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
    console.log('folder ' + process.cwd())
    console.log('Worker 1 now listening on ' + config.bindaddress + ':' + config.port)
  })
  setInterval(() => {}, 1000)
}
`

const folders: string[] = []
/** Every server a spec started; each ends after its spec, also one that failed. */
const servers: ShowdownServer[] = []
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.stop()))
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

const started = (options: ShowdownOptions): ShowdownServer => {
  const server = startShowdown(options)
  servers.push(server)
  return server
}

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

  it('starts with the guard in every process and the lifeline in the leader', () => {
    const { command, args, env } = showdownSpawn(5190, { NODE_OPTIONS: '--no-warnings' })
    expect(command).toBe(process.execPath)
    expect(args).toEqual([
      '--import',
      GUARD_FILE,
      '--import',
      LIFELINE_FILE,
      'pokemon-showdown',
      'start',
      '--skip-build',
      '5190',
    ])
    expect(env.NODE_OPTIONS).toBe(`--no-warnings --import "${GUARD_FILE}"`)
  })

  it('refuses a host off the machine in a process the server starts, and ends them all', async () => {
    const lines: string[] = []
    const server = started({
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

  it('names a key made for this start in the config, and only its public half', async () => {
    const dir = standInCheckout()
    const publicHalves: unknown[] = []
    for (const start of [1, 2]) {
      const server = started({ port: 5190, dir })
      await server.ready
      const text = readFileSync(join(dir, 'config', 'config.js'), 'utf8')
      const config = configOf(text)
      expect(config.loginserverkeyalgo, `start ${String(start)}`).toBe('RSA-SHA256')
      const publicHalf = createPublicKey(server.signInKey).export({ type: 'spki', format: 'pem' })
      expect(config.loginserverpublickey).toBe(publicHalf)
      expect(text).not.toMatch(/PRIVATE/)
      expect(inspect(server, { depth: 9 })).not.toMatch(/PRIVATE|BEGIN/)
      const signed = createSign('RSA-SHA256').update('a,b').sign(server.signInKey, 'hex')
      const verifier = createVerify(String(config.loginserverkeyalgo)).update('a,b')
      expect(verifier.verify(String(config.loginserverpublickey), signed, 'hex')).toBe(true)
      publicHalves.push(config.loginserverpublickey)
      await server.stop()
    }
    expect(publicHalves[0]).not.toBe(publicHalves[1])
  }, 30_000)

  it('starts a server on another port from its own copy of the checkout', async () => {
    const parent = mkdtempSync(join(tmpdir(), 'live-server-copy-'))
    folders.push(parent)
    const source = join(parent, 'server')
    mkdirSync(join(source, 'dist'), { recursive: true })
    mkdirSync(join(source, '.git'))
    mkdirSync(join(source, 'config'))
    mkdirSync(join(source, 'logs', 'chat'), { recursive: true })
    writeFileSync(join(source, 'pokemon-showdown'), STAND_IN)
    writeFileSync(join(source, '.git', 'HEAD'), `${SHOWDOWN_COMMIT}\n`)
    writeFileSync(join(source, 'config', 'config.js'), showdownConfig(5190))
    writeFileSync(join(source, 'logs', 'chat', 'old.txt'), 'an old line')
    const lines: string[] = []
    const server = started({ port: 5191, dir: source, log: (line) => lines.push(line) })
    await server.ready
    const copy = join(parent, 'server-5191')
    expect(lines).toContain(`folder ${copy}`)
    expect(configOf(readFileSync(join(copy, 'config', 'config.js'), 'utf8')).port).toBe(5191)
    expect(readFileSync(join(source, 'config', 'config.js'), 'utf8')).toBe(showdownConfig(5190))
    expect(existsSync(join(copy, 'logs', 'chat'))).toBe(true)
    expect(existsSync(join(copy, 'logs', 'chat', 'old.txt'))).toBe(false)
    await server.stop()
    writeFileSync(join(copy, 'kept.txt'), 'the copy stays while it holds the pin')
    await started({ port: 5191, dir: source }).ready
    expect(existsSync(join(copy, 'kept.txt'))).toBe(true)
    await servers.splice(0).pop()?.stop()
    writeFileSync(join(copy, '.git', 'HEAD'), '0000000000000000000000000000000000000000\n')
    await started({ port: 5191, dir: source }).ready
    expect(existsSync(join(copy, 'kept.txt'))).toBe(false)
  }, 30_000)

  it('refuses to copy a checkout that is not at the pin', () => {
    const source = standInCheckout()
    expect(() => started({ port: 5191, dir: source })).toThrow(/not at .*--fetch/)
    expect(existsSync(`${source}-5191`)).toBe(false)
  })

  it('says the server ended before it listened', async () => {
    const dir = standInCheckout()
    writeFileSync(join(dir, 'pokemon-showdown'), 'process.exit(4)')
    await expect(startShowdown({ port: 5190, dir }).ready).rejects.toThrow(/ended with 4/)
  })

  it("runs a step, passing its output through, and keeps the guard's refusals", async () => {
    const line = 'live-guard: refused 192.0.2.1:80'
    const script = `process.stderr.write('a line\\n${line}\\n')`
    const step = { command: process.execPath, args: ['-e', script] }
    expect(await runStep(step, tmpdir())).toEqual([line])
    const failing = { command: process.execPath, args: ['-e', 'process.exit(3)'] }
    await expect(runStep(failing, tmpdir())).rejects.toThrow(/exited with 3/)
  })

  // Scene: the practice run asks for its battle room by number; the server numbers rooms from the
  // count in its copy's logs/lastbattle.txt, and the user's server on 5190 keeps its own count.
  it("sets the first battle in a copy's logs, and refuses it on the default port", () => {
    const dir = standInCheckout()
    setFirstBattle(dir, 5191, 7)
    expect(readFileSync(join(dir, 'logs', 'lastbattle.txt'), 'utf8')).toBe('6')
    setFirstBattle(dir, 5191, 1)
    expect(readFileSync(join(dir, 'logs', 'lastbattle.txt'), 'utf8')).toBe('0')
    const refusal = /--room .*not on 5190/
    expect(() => {
      setFirstBattle(dir, 5190, 7)
    }).toThrow(refusal)
    expect(() => startShowdown({ port: 5190, dir, firstBattle: 7 })).toThrow(refusal)
    expect(readFileSync(join(dir, 'logs', 'lastbattle.txt'), 'utf8')).toBe('0')
  })

  it('asks for the fetch when the checkout is missing', () => {
    expect(() => startShowdown({ port: 5190, dir: join(tmpdir(), 'live-server-none') })).toThrow(
      /live-server\.ts --fetch/,
    )
  })
})
