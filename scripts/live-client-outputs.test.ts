import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { AUTOCONFIG_MARKERS, clientConfig } from './live-client-config.ts'
import { PLAY } from './live-client-edits.ts'
import { CLIENT_OUTPUTS, outputFaults } from './live-client-outputs.ts'

const folders: string[] = []
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

const [BEGIN, END] = AUTOCONFIG_MARKERS

/** A config as the build leaves it: the example, the filled block, then our lines. */
const BUILT_CONFIG = clientConfig('var Config = Config || {};\n').replace(
  `${BEGIN}\n${END}`,
  `${BEGIN}\nConfig.version = "0";\n${END}`,
)

function write(root: string, file: string, text: string): void {
  mkdirSync(dirname(join(root, file)), { recursive: true })
  writeFileSync(join(root, file), text)
}

/** A built client in a temporary folder: every output, local addresses only. */
function builtClient(): string {
  const root = mkdtempSync(join(tmpdir(), 'live-client-outputs-'))
  folders.push(root)
  for (const file of CLIENT_OUTPUTS) write(root, file, '/* built */\n')
  write(root, 'config/config.js', BUILT_CONFIG)
  const page = '<link rel="stylesheet" href="/style/client.css?a1"><script src="/js/client.js?b2">'
  write(root, `${PLAY}/caches/index-old.html`, page)
  write(root, `${PLAY}/caches/index-new.html`, page)
  write(root, `${PLAY}/style/client.css`, '.a { background: url(/fx/invented.png); }\n')
  write(root, `${PLAY}/js/lib/invented.js`, 'var origin = location.protocol + "//" + host;\n')
  return root
}

describe('the output check', () => {
  it('passes a complete build', () => {
    expect(outputFaults(builtClient())).toEqual([])
  })

  it('lists each missing output', () => {
    const root = builtClient()
    rmSync(join(root, PLAY, 'js', 'client-main.js'))
    rmSync(join(root, PLAY, 'data', 'text', 'en.js'))
    expect(outputFaults(root)).toEqual([
      `missing ${PLAY}/js/client-main.js`,
      `missing ${PLAY}/data/text/en.js`,
    ])
  })

  it('lists a build without the edit record as missing it', () => {
    const root = builtClient()
    rmSync(join(root, 'irv-edit-record.json'))
    expect(outputFaults(root)).toEqual(['missing irv-edit-record.json'])
  })

  it('names the outputs of the plan', () => {
    expect(CLIENT_OUTPUTS).toEqual([
      `${PLAY}/caches/index-old.html`,
      `${PLAY}/caches/index-new.html`,
      `${PLAY}/js/client-main.js`,
      `${PLAY}/js/client-connection-worker.js`,
      `${PLAY}/js/oldclient/client.js`,
      `${PLAY}/js/battledata.js`,
      `${PLAY}/js/server/chat-formatter.js`,
      `${PLAY}/data/pokedex.js`,
      `${PLAY}/data/moves.js`,
      `${PLAY}/data/text/en.js`,
      `${PLAY}/data/graphics.js`,
      `${PLAY}/data/commands.js`,
      'config/config.js',
      'irv-edit-record.json',
    ])
  })

  it.each([
    ['a template', 'var a = `https://${Config.routes.client}/x`;'],
    ['a joined text', "var a = 'https://' + Config.routes.client;"],
    ['a compiled template', 'var a = "https://".concat(Config.routes.client, "/x");'],
  ])('fails on %s of https:// before the client route in the built scripts', (_kind, line) => {
    const root = builtClient()
    write(root, `${PLAY}/js/oldclient/client.js`, `${line}\n`)
    write(root, `${PLAY}/data/graphics.js`, `${line}\n`)
    expect(outputFaults(root)).toEqual([
      `https:// before Config.routes.client in ${PLAY}/js/oldclient/client.js`,
      `https:// before Config.routes.client in ${PLAY}/data/graphics.js`,
    ])
  })

  it('passes a double-quoted joined text, which no rule touches', () => {
    const root = builtClient()
    const line = '// url = "https://" + Config.routes.client + "/action.php";'
    write(root, `${PLAY}/js/oldclient/client-teambuilder.js`, `${line}\n`)
    expect(outputFaults(root)).toEqual([])
  })

  it("fails on a page's script or style from Showdown's site, and on a style's picture", () => {
    const root = builtClient()
    write(
      root,
      `${PLAY}/caches/index-old.html`,
      '<a href="https://play.pokemonshowdown.com/x">a link may stay</a>\n' +
        '<script src="//play.pokemonshowdown.com/js/client.js?a"></script>\n',
    )
    write(
      root,
      `${PLAY}/caches/index-new.html`,
      '<link rel="icon" href="https://play.pokemonshowdown.com/favicon.ico">\n',
    )
    write(
      root,
      `${PLAY}/style/client.css`,
      ".a { background: url('https://play.pokemonshowdown.com/fx/x.png'); }\n",
    )
    expect(outputFaults(root)).toEqual([
      `${PLAY}/caches/index-old.html loads from Showdown's site`,
      `${PLAY}/caches/index-new.html loads from Showdown's site`,
      `${PLAY}/style/client.css loads from Showdown's site`,
    ])
  })

  it('fails on a config whose lines come before the filled block or after an empty one', () => {
    const root = builtClient()
    write(root, 'config/config.js', clientConfig('var Config = Config || {};\n'))
    expect(outputFaults(root)).toEqual([
      'config/config.js lacks our lines after a filled autoconfig block',
    ])
    const ours = BUILT_CONFIG.slice(BUILT_CONFIG.indexOf(END) + END.length)
    write(root, 'config/config.js', `${ours}\n${BEGIN}\nConfig.version = "0";\n${END}\n`)
    expect(outputFaults(root)).toEqual([
      'config/config.js lacks our lines after a filled autoconfig block',
    ])
  })
})
