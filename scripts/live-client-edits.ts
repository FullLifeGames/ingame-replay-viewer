// The edit list of Showdown's own client (#185, D1): text rules the fetch applies to the client's
// extracted source before its build (scripts/live-client.ts). Served over plain HTTP on a port,
// the pinned client would take its own origin for https://<host>, never load its options and
// teams, and load its pictures, styles and scripts from Showdown's site; the rules point all of it
// at the server that serves the client, add a link to the licences page to both footers, let the
// new client's top bar offer a name when the login knows nobody, and post the typed name with
// the login (E8, E8b), keep the server's port in the new client's worker over https (E9) and in its
// fallback without the worker over http (E10), and give the old client's socket to `localhost` the
// page's scheme (E11). Each rule counts its sites per file at the pin and throws on another count,
// so a change upstream stops the fetch by name.
// The rules quote short names and signatures of the client, no more.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { LICENCES_PAGE } from './gen5-files.ts'

/** One rule: what it finds and puts, and how often it finds it in each file at the pin. */
export interface EditRule {
  readonly id: string
  /** The rule in words, as the licences page lists it. */
  readonly words: string
  /** The client's files, relative to its checkout, and the number of sites in each. */
  readonly files: Readonly<Record<string, number>>
  readonly find: RegExp
  readonly put: string
}

/** The folder of the client's checkout that its server serves. */
export const PLAY = 'play.pokemonshowdown.com'
const SRC = `${PLAY}/src`

/** A global pattern that finds `text` as it is. */
const literal = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')

/** The text `pattern` finds when it finds that one string as it is, as `literal` builds it. */
export function literalText(pattern: RegExp): string | undefined {
  const text = pattern.source.replace(/\\(.)/g, '$1')
  const built = literal(text)
  return built.source === pattern.source && built.flags === pattern.flags ? text : undefined
}

/** Showdown's site with or without a scheme, which the client's pages and styles load from. */
const SHOWDOWN_SITE = /(?:https:)?\/\/play\.pokemonshowdown\.com\//g

const LICENCES_LINK = ` | <a href="/${LICENCES_PAGE}" target="_blank">Licences and source</a>`

/**
 * The rules in the order they run, with their counts at the pin, confirmed against the extracted
 * checkout by the first fetch (#185, 185-2).
 */
export const EDITS: readonly EditRule[] = [
  {
    id: 'E1',
    words: 'Addresses of the client built as https:// take the scheme of the page',
    files: {
      [`${SRC}/client-connection.ts`]: 2,
      [`${SRC}/client-main.ts`]: 2,
      [`${SRC}/panel-topbar.tsx`]: 2,
      [`${SRC}/battle-animations-moves.ts`]: 27,
      [`${SRC}/battle-sound.ts`]: 1,
      [`${SRC}/battle-team-editor.tsx`]: 1,
      [`${SRC}/battle-log.ts`]: 1,
    },
    find: literal('https://${Config.routes.client}'),
    put: '${location.protocol}//${Config.routes.client}',
  },
  {
    id: 'E1b',
    words: 'The same addresses in their joined form',
    files: {
      [`${SRC}/client-connection.ts`]: 2,
      [`${SRC}/oldclient/client.js`]: 1,
      [`${SRC}/oldclient/client-teambuilder.js`]: 1,
      [`${SRC}/oldclient/storage.js`]: 1,
    },
    find: literal("'https://' + Config.routes.client"),
    put: "location.protocol + '//' + Config.routes.client",
  },
  {
    id: 'E2',
    words: 'The check for the storage origin compares the host with its port',
    files: { [`${SRC}/oldclient/storage.js`]: 1, [`${SRC}/client-connection.ts`]: 1 },
    find: /(?<=location\.)hostname(?=(?:\}`)? === (?:PS)?Storage\.origin)/g,
    put: 'host',
  },
  {
    id: 'E3',
    words: "Two pictures load from the client's server instead of Showdown's site",
    files: { [`${SRC}/panel-popups.tsx`]: 1, [`${SRC}/oldclient/client-mainmenu.js`]: 1 },
    find: SHOWDOWN_SITE,
    put: '/',
  },
  {
    id: 'E4',
    words: "Background and type pictures of the styles load from the client's server",
    files: {
      [`${PLAY}/style/client.css`]: 7,
      [`${PLAY}/style/oldclient.css`]: 7,
      [`${PLAY}/style/client2.css`]: 7,
      [`${PLAY}/style/sim-types.css`]: 20,
    },
    find: SHOWDOWN_SITE,
    put: '/',
  },
  {
    id: 'E5',
    words: "The pages load their scripts, styles and pictures from the client's server",
    files: { [`${PLAY}/index-old.html`]: 48, [`${PLAY}/index-new.html`]: 1 },
    find: SHOWDOWN_SITE,
    put: '/',
  },
  {
    id: 'E6',
    words: "The footers of both pages and of the new client's menu link the licences page",
    files: {
      [`${PLAY}/index-old.html`]: 1,
      [`${PLAY}/index-new.html`]: 1,
      [`${SRC}/panel-mainmenu.tsx`]: 1,
    },
    // The place after the footer's last link, as a page writes it or as the new client's menu
    // writes it through its translation tag, unless the licences link already follows.
    find: new RegExp(`(?<=Privacy(?:\`\\})?</a>)(?!${literal(LICENCES_LINK).source})`, 'g'),
    put: LICENCES_LINK,
  },
  {
    id: 'E7',
    words:
      "The new client's top bar offers a name once the login answers with nobody, as no later message redraws it here",
    files: { [`${SRC}/panel-mainmenu.tsx`]: 1 },
    find: /(?<=PS\.user\.initializing = false;)(?=\s*return;)/g,
    put: ' PS.user.update(null);',
  },
  {
    id: 'E8',
    words:
      'The old client posts the typed name with its getassertion, so a reload takes the name back as typed',
    files: { [`${SRC}/oldclient/client.js`]: 1 },
    find: literal("act: 'getassertion',"),
    put: "act: 'getassertion', name: name,",
  },
  {
    id: 'E8b',
    words: 'The new client posts the typed name with its getassertion, for the same reason',
    files: { [`${SRC}/client-main.ts`]: 1 },
    find: literal("'getassertion', { userid, challstr"),
    put: "'getassertion', { userid, name, challstr",
  },
  {
    id: 'E9',
    words:
      "The new client's worker dials the server's port over https too, as the client is served on a port of its own",
    files: { [`${SRC}/client-connection-worker.ts`]: 1 },
    find: literal("serverInfo.protocol === 'https' ? '' : "),
    put: '',
  },
  {
    id: 'E10',
    words:
      "The new client's connection without its worker dials the server's port over http too, not one that is set over https alone",
    files: { [`${SRC}/client-connection.ts`]: 1 },
    find: literal("server.protocol === 'https' ? `:${server.port}` : `:${server.httpport!}`"),
    put: '`:${server.port}`',
  },
  {
    id: 'E11',
    words:
      "The old client's socket to localhost takes the page's scheme, so an https page dials wss",
    files: { [`${SRC}/oldclient/client.js`]: 1 },
    find: literal("var url = 'ws://' + Config.server.host"),
    put: "var url = location.protocol.replace('http', 'ws') + '//' + Config.server.host",
  },
]

/** `text` with every site of `rule` replaced, and the number of sites. */
export function replaceSites(rule: EditRule, text: string): { text: string; sites: number } {
  const sites = text.match(rule.find)?.length ?? 0
  return { text: text.replace(rule.find, () => rule.put), sites }
}

/** Applies every rule in order to the client's files by path; throws on a missing file or a count
 * other than the pin's. */
export function applyEdits(texts: ReadonlyMap<string, string>): Map<string, string> {
  const edited = new Map(texts)
  for (const rule of EDITS) {
    for (const [file, count] of Object.entries(rule.files)) {
      const text = edited.get(file)
      if (text === undefined) throw new Error(`live-client: ${rule.id} has no file ${file}`)
      const done = replaceSites(rule, text)
      if (done.sites !== count) {
        const found = String(done.sites)
        throw new Error(`live-client: ${rule.id} found ${found} in ${file}, not ${String(count)}`)
      }
      edited.set(file, done.text)
    }
  }
  return edited
}

/** Applies the edit list to the checkout at `root`, writing no file unless every rule holds; a
 * missing file fails by name in applyEdits. Returns the rules it applied: each one found exactly
 * the counts of its table, or applyEdits threw. */
export function editClient(root: string): readonly EditRule[] {
  const files = new Set(EDITS.flatMap((rule) => Object.keys(rule.files)))
  const present = [...files].filter((file) => existsSync(join(root, file)))
  const texts = new Map(present.map((file) => [file, readFileSync(join(root, file), 'utf8')]))
  for (const [file, text] of applyEdits(texts)) writeFileSync(join(root, file), text)
  return EDITS
}
