import { join } from 'node:path'
import { runInNewContext } from 'node:vm'

import { describe, expect, it } from 'vitest'

import { archiveName } from './gen5-manifest.ts'
import { pinFaults } from './gen5-manifest-check.ts'
import {
  AUTOCONFIG_MARKERS,
  buildSteps,
  CLIENT_PATHS,
  CLIENT_SOURCE,
  clientConfig,
  SERVER_SOURCE,
} from './live-client.ts'
import { GUARD_FILE, SHOWDOWN_COMMIT } from './live-server.ts'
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
