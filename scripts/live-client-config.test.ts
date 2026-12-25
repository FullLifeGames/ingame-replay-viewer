// The config of Showdown's own client (#185, #248): the lines that point both clients at the server
// that serves them, run as a script in a page's place under the address the page was opened at.
import { runInNewContext } from 'node:vm'

import { describe, expect, it } from 'vitest'

import { AUTOCONFIG_MARKERS, clientConfig, configHolds } from './live-client-config.ts'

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

interface Ran {
  routes: { client: string }
  defaultserver: Record<string, unknown>
}

/** What the config sets on the page opened at `address`. */
function ranAt(address: string): Ran {
  const { protocol, host, hostname, port } = new URL(address)
  const context: { location: object; Config?: Ran } = {
    location: { protocol, host, hostname, port },
  }
  runInNewContext(filled(clientConfig(EXAMPLE)), context)
  if (context.Config === undefined) throw new Error('the config set nothing')
  return context.Config
}

const server = (host: string, port: number) => ({ id: 'local', host, port, registered: false })
/** Over https the old client reads `https`, the new one takes `httpport` for its scheme; both dial
 * `port`. */
const secure = (host: string, port: number) => ({
  ...server(host, port),
  https: true,
  httpport: port,
})

describe('the client config', () => {
  const config = clientConfig(EXAMPLE)
  const ours = config.slice(EXAMPLE.length)

  it('keeps the example first, then both markers, then our four lines', () => {
    expect(config.startsWith(EXAMPLE)).toBe(true)
    const lines = ours.trimEnd().split('\n')
    expect(lines.slice(0, 2)).toEqual([BEGIN, END])
    expect(lines).toHaveLength(6)
  })

  it('names no host and no port of ours', () => {
    expect(ours).not.toMatch(/localhost|pokemonshowdown|\d+\.\d+\.\d+\.\d+/)
    expect(ours.match(/\d+/g)).toEqual(['80', '443', '443'])
  })

  it('points the client at the server that serves it, over http by port alone', () => {
    const ran = ranAt('http://192.0.2.10:5189/')
    expect(ran.routes.client).toBe('192.0.2.10:5189')
    expect(ran.defaultserver).toEqual(server('192.0.2.10', 5189))
    expect(ranAt('http://name.example/').defaultserver).toEqual(server('name.example', 80))
  })

  // Scene: a proxy in front of the client's server, which the browser opens over https (#248).
  it('takes the scheme and the port of an https address', () => {
    const ran = ranAt('https://name.example:8450/')
    expect(ran.routes.client).toBe('name.example:8450')
    expect(ran.defaultserver).toEqual(secure('name.example', 8450))
    expect(ranAt('https://name.example/').defaultserver).toEqual(secure('name.example', 443))
  })

  // A build whose config is from before a line of ours takes the config step again.
  it('holds only with every line of ours after the filled block', () => {
    const built = filled(config)
    expect(configHolds(built)).toBe(true)
    expect(configHolds(config)).toBe(false)
    for (const line of ours.trimEnd().split('\n').slice(2)) {
      expect(configHolds(built.replace(`${line}\n`, ''))).toBe(false)
    }
  })
})
