// What the build of Showdown's own client must yield (#185): the check that ends the fetch
// (scripts/live-client.ts). It lists each output the client server needs that is missing, a config
// whose lines of ours do not follow the block the build fills, an address the edit list should
// have turned to the page's own scheme that is still https:// in the built scripts, and a script,
// style or picture the built pages and styles would load from Showdown's site.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { configHolds } from './live-client-config.ts'
import { PLAY } from './live-client-edits.ts'
import { RECORD_FILE } from './live-client-record.ts'

/** The files the client server serves or the fetch writes, relative to the client's checkout. */
export const CLIENT_OUTPUTS: readonly string[] = [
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
  RECORD_FILE,
]

const CONFIG = 'config/config.js'

/** https:// before the client's route in the forms rules E1 and E1b turn: a template, its compiled
 * form, and a single-quoted joined text. The double-quoted joins of the cross-origin branches and
 * a comment stay, as no rule touches them. */
const HTTPS_ROUTE =
  /https:\/\/\$\{Config\.routes\.client\}|"https:\/\/"\.concat\(\s*Config\.routes\.client|'https:\/\/'\s*\+\s*Config\.routes\.client/

/** A script's or style's address in a page, or a picture's in a style, on Showdown's site. */
const PAGE_LOAD =
  /<(?:script|link)\b[^>]*?\b(?:src|href)=["']?(?:https?:)?\/\/play\.pokemonshowdown\.com\//i
const STYLE_LOAD = /url\(\s*["']?(?:https?:)?\/\/play\.pokemonshowdown\.com\//i

const read = (root: string, file: string) => readFileSync(join(root, file), 'utf8')

/** The files of `folder` under the checkout `root` that end in `ending`, sorted, by path. */
function filesIn(root: string, folder: string, ending: string): string[] {
  const dir = join(root, folder)
  if (!existsSync(dir)) return []
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith(ending))
    .sort()
    .map((file) => `${folder}/${file.split('\\').join('/')}`)
}

/** The files of `files` present under `root` whose text matches `pattern`. */
const matching = (root: string, files: readonly string[], pattern: RegExp) =>
  files.filter((file) => existsSync(join(root, file)) && pattern.test(read(root, file)))

/** Every fault of the built client at `root`, in a fixed order; none for a sound build. */
export function outputFaults(root: string): string[] {
  const missing = CLIENT_OUTPUTS.filter((file) => !existsSync(join(root, file)))
  const config =
    existsSync(join(root, CONFIG)) && !configHolds(read(root, CONFIG))
      ? [`${CONFIG} lacks our lines after a filled autoconfig block`]
      : []
  const scripts = [...filesIn(root, `${PLAY}/js`, '.js'), `${PLAY}/data/graphics.js`]
  const pages = CLIENT_OUTPUTS.filter((file) => file.startsWith(`${PLAY}/caches/`))
  const styles = filesIn(root, `${PLAY}/style`, '.css')
  return [
    ...missing.map((file) => `missing ${file}`),
    ...config,
    ...matching(root, scripts, HTTPS_ROUTE).map(
      (file) => `https:// before Config.routes.client in ${file}`,
    ),
    ...[...matching(root, pages, PAGE_LOAD), ...matching(root, styles, STYLE_LOAD)].map(
      (file) => `${file} loads from Showdown's site`,
    ),
  ]
}
