import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { runInNewContext } from 'node:vm'

import { afterEach, describe, expect, it } from 'vitest'

import { archiveName } from './gen5-manifest.ts'
import { pinFaults } from './gen5-manifest-check.ts'
import {
  buildSteps,
  CLIENT_PATHS,
  CLIENT_SOURCE,
  type FetchTools,
  fetchPhases,
  SERVER_SOURCE,
} from './live-client.ts'
import { AUTOCONFIG_MARKERS, clientConfig } from './live-client-config.ts'
import { EDITS } from './live-client-edits.ts'
import { invented } from './live-client-edits-sample.ts'
import { readRecord, RECORD_FILE, recordedRules } from './live-client-record.ts'
import { GUARD_FILE, SHOWDOWN_COMMIT, type Step } from './live-server.ts'
import { REPO_DIR } from './rom-paths.ts'

const CLIENT_COMMIT = 'ce010f8d7c2a526368797e381a5be6b12f23a17b'

describe('the pins', () => {
  it('pin the client and the server by commit and tar', () => {
    expect([...pinFaults(CLIENT_SOURCE), ...pinFaults(SERVER_SOURCE)]).toEqual([])
    expect(CLIENT_SOURCE).toMatchObject({
      name: 'pokemon-showdown-client',
      repository: 'https://github.com/smogon/pokemon-showdown-client',
      commit: CLIENT_COMMIT,
      tar: 'ea8e83c316bd981bc8b90bb305b2ff183abca01e106c7dd444f4bd6db553287d',
    })
    expect(SERVER_SOURCE).toMatchObject({
      name: 'pokemon-showdown',
      repository: 'https://github.com/smogon/pokemon-showdown',
      commit: SHOWDOWN_COMMIT,
      tar: 'ae22251ca24358ba8407fccaead6522b0335a977da1e40c395ce0c655fe2e0ba',
    })
  })

  it('name the archives by source and commit', () => {
    expect(archiveName(CLIENT_SOURCE)).toBe(`pokemon-showdown-client-${CLIENT_COMMIT}.tar.gz`)
    expect(archiveName(SERVER_SOURCE)).toBe(`pokemon-showdown-${SHOWDOWN_COMMIT}.tar.gz`)
  })
})

/** An invented config example in the shape of the client's: a server of Showdown's own. */
const EXAMPLE = [
  '/* invented example */',
  'var Config = Config || {};',
  "Config.defaultserver = { id: 'invented', host: 'example.invalid', port: 443, httpport: 8000 };",
  '',
].join('\n')

const [BEGIN, END] = AUTOCONFIG_MARKERS

/** The config as the client's build leaves it: the autoconfig block filled in place. */
const filled = (config: string) =>
  config.replace(
    `${BEGIN}\n${END}`,
    `${BEGIN}\nConfig.version = "0";\nConfig.routes = { client: 'example.invalid' };\n${END}`,
  )

const LOCATION = {
  host: '192.0.2.10:5189',
  hostname: '192.0.2.10',
  port: '5189',
  protocol: 'http:',
}

interface Ran {
  routes: { client: string }
  defaultserver: Record<string, unknown>
}

describe('the client config', () => {
  const config = clientConfig(EXAMPLE)
  const ours = config.slice(EXAMPLE.length)

  it('keeps the example first, then both markers, then our three lines', () => {
    expect(config.startsWith(EXAMPLE)).toBe(true)
    const lines = ours.trimEnd().split('\n')
    expect(lines.slice(0, 2)).toEqual([BEGIN, END])
    expect(lines).toHaveLength(5)
  })

  it('names no host and no port of ours', () => {
    expect(ours).not.toMatch(/localhost|pokemonshowdown|\d+\.\d+\.\d+\.\d+/)
    expect(ours.match(/\d+/g)).toEqual(['80'])
  })

  it('points the client at the server that serves it', () => {
    const context: { location: typeof LOCATION; Config?: Ran } = { location: LOCATION }
    runInNewContext(filled(config), context)
    expect(context.Config?.routes.client).toBe('192.0.2.10:5189')
    expect(context.Config?.defaultserver).toEqual({
      id: 'local',
      host: '192.0.2.10',
      port: 5189,
      registered: false,
    })
  })
})

describe('the build steps', () => {
  const steps = buildSteps({ NODE_OPTIONS: '--no-warnings' })

  it('install the dev packages too, then build in full with the guard', () => {
    expect(steps.map(({ command, args }) => [command, ...args].join(' '))).toEqual([
      'npm ci --ignore-scripts --no-audit --no-fund',
      `${process.execPath} --import ${GUARD_FILE} build full --no-update`,
    ])
  })

  it('load the guard in every process of the build and keep git and npm at home', () => {
    const env = steps[1]?.env ?? {}
    expect(env.NODE_OPTIONS).toBe(`--no-warnings --import "${GUARD_FILE}"`)
    expect(env.npm_config_update_notifier).toBe('false')
    expect(env.GIT_CEILING_DIRECTORIES).toBe(join(REPO_DIR, '.cache', 'showdown'))
    expect(CLIENT_PATHS.client).toBe(join(REPO_DIR, '.cache', 'showdown', 'client'))
  })
})

const folders: string[] = []
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

/** The fetch's folders in a temporary directory; the server's checkout at the pin and built when
 * `server` is set, with a log file the copy leaves out. */
function fixturePaths(server: 'built' | 'none' | 'off-pin') {
  const root = mkdtempSync(join(tmpdir(), 'live-client-'))
  folders.push(root)
  const paths = {
    root,
    client: join(root, 'client'),
    git: join(root, 'client-git'),
    sources: join(root, 'sources'),
    server: join(root, 'server'),
  }
  if (server === 'none') return paths
  for (const dir of ['dist', '.git', 'logs/chat'])
    mkdirSync(join(paths.server, dir), { recursive: true })
  const head = server === 'built' ? SHOWDOWN_COMMIT : '0'.repeat(40)
  writeFileSync(join(paths.server, '.git', 'HEAD'), `${head}\n`)
  writeFileSync(join(paths.server, 'dist', 'built.js'), '/* built */')
  writeFileSync(join(paths.server, 'logs', 'chat', 'old.txt'), 'an old line')
  return paths
}

const REFUSAL = 'live-guard: refused 192.0.2.1:80'

/** Tools that record each call instead of fetching, archiving or running anything. */
function fakeTools() {
  const calls: string[] = []
  const steps: Step[] = []
  const tools: FetchTools = {
    git: (args) => {
      calls.push(`git ${args.join(' ')}`)
      return args.includes('rev-parse') ? `${CLIENT_SOURCE.commit}\n` : ''
    },
    archive: (dir, source) => {
      calls.push(`archive ${source.name} from ${dir}`)
      return Promise.resolve(1)
    },
    run: (step) => {
      calls.push(`run ${step.command}`)
      steps.push(step)
      return Promise.resolve(step.args.includes('build') ? [REFUSAL] : [])
    },
  }
  return { tools, calls, steps }
}

async function runPhases(phases: ReturnType<typeof fetchPhases>, ...names: string[]) {
  for (const name of names) await phases.find((phase) => phase.name === name)?.run()
}

describe('the fetch', () => {
  it('runs its phases in order, the server check first', () => {
    const { tools } = fakeTools()
    expect(fetchPhases(fixturePaths('built'), tools, []).map(({ name }) => name)).toEqual([
      'server',
      'fetch',
      'archives',
      'extract',
      'edit',
      'config',
      'copy',
      'install',
      'build',
      'check',
      'clean',
    ])
  })

  it.each([
    ['none', /no Showdown build in .*: run node scripts\/live-server\.ts --fetch first/],
    [
      'off-pin',
      /server is at 0{40}, not 992df22b.*: run node scripts\/live-server\.ts --fetch first/,
    ],
  ] as const)('stops before any fetch when the server is %s', async (server, message) => {
    const { tools, calls } = fakeTools()
    const phases = fetchPhases(fixturePaths(server), tools, [])
    await expect(runPhases(phases, ...phases.map(({ name }) => name))).rejects.toThrow(message)
    expect(calls).toEqual([])
  })

  it('fetches the client by commit and places both archives', async () => {
    const paths = fixturePaths('built')
    const { tools, calls } = fakeTools()
    await runPhases(fetchPhases(paths, tools, []), 'server', 'fetch', 'archives')
    expect(calls[0]).toBe(`git init -q --bare ${paths.git}`)
    expect(calls.slice(-2)).toEqual([
      `archive pokemon-showdown-client from ${paths.git}`,
      `archive pokemon-showdown from ${paths.server}`,
    ])
    expect(existsSync(paths.sources)).toBe(true)
  })

  it("extracts the client's verified archive into a fresh folder", async () => {
    const paths = fixturePaths('built')
    mkdirSync(paths.client)
    writeFileSync(join(paths.client, 'stale.txt'), 'from an earlier run')
    const { tools, steps } = fakeTools()
    await runPhases(fetchPhases(paths, tools, []), 'extract')
    expect(existsSync(join(paths.client, 'stale.txt'))).toBe(false)
    const archive = join(paths.sources, archiveName(CLIENT_SOURCE))
    expect(steps.map(({ command, args }) => [command, ...args])).toEqual([
      ['tar', '-xzf', archive, '-C', paths.client, '--strip-components=1'],
    ])
  })

  it('writes the record of the edits and the viewer commit after the edited files', async () => {
    const paths = fixturePaths('built')
    for (const [file, text] of invented().before) {
      mkdirSync(dirname(join(paths.client, file)), { recursive: true })
      writeFileSync(join(paths.client, file), text)
    }
    await runPhases(fetchPhases(paths, fakeTools().tools, []), 'edit')
    expect(existsSync(join(paths.client, RECORD_FILE))).toBe(true)
    const record = readRecord(paths.client)
    expect(record.viewer).toEqual({ commit: CLIENT_SOURCE.commit })
    expect(recordedRules(record)).toEqual(EDITS)
  })

  it('writes the config from the example and copies the server without its logs', async () => {
    const paths = fixturePaths('built')
    mkdirSync(join(paths.client, 'config'), { recursive: true })
    writeFileSync(join(paths.client, 'config', 'config-example.js'), 'var Config = {};\n')
    await runPhases(fetchPhases(paths, fakeTools().tools, []), 'config', 'copy')
    const config = readFileSync(join(paths.client, 'config', 'config.js'), 'utf8')
    expect(config).toBe(clientConfig('var Config = {};\n'))
    const copy = join(paths.client, 'caches', 'pokemon-showdown')
    expect(readFileSync(join(copy, 'dist', 'built.js'), 'utf8')).toBe('/* built */')
    expect(existsSync(join(copy, 'logs', 'chat', 'old.txt'))).toBe(false)
  })

  it("installs and builds in the client's folder and keeps the guard's refusals", async () => {
    const paths = fixturePaths('built')
    const { tools, steps } = fakeTools()
    const refused: string[] = []
    await runPhases(fetchPhases(paths, tools, refused), 'install', 'build')
    expect(steps.map(({ command }) => command)).toEqual(buildSteps().map(({ command }) => command))
    expect(refused).toEqual([REFUSAL])
  })

  it('fails the check on a missing output and removes the copy at the end', async () => {
    const paths = fixturePaths('built')
    const phases = fetchPhases(paths, fakeTools().tools, [])
    await runPhases(phases, 'copy')
    await expect(runPhases(phases, 'check')).rejects.toThrow(
      /missing play\.pokemonshowdown\.com\/caches\/index-old\.html/,
    )
    await runPhases(phases, 'clean')
    expect(existsSync(join(paths.client, 'caches', 'pokemon-showdown'))).toBe(false)
  })
})
