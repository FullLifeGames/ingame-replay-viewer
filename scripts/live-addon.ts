// The live add-on's user script (#178): src/web/addon/main.ts bundled into one classic script, and
// the header that the script manager reads. The header asks for the manager's storage and the
// page's window alone: no network, no cookie. The page server writes it for the address it was asked
// under (L4-2b), so no private address sits in the source. The build stays in memory; its cache
// goes to build/addon/, out of the tracked tree. The specs run the script in node:vm and in two
// Chromium tabs (e2e/live-addon.spec.ts).
import type { IncomingMessage } from 'node:http'
import { join } from 'node:path'

import { build } from 'vite'

import { ADDON_SCRIPT } from '../src/web/practice/live-names.ts'
import { REPO_DIR } from './rom-paths.ts'

const ADDON_DIR = join(REPO_DIR, 'src', 'web', 'addon')

/** The five things the script asks the manager for, and nothing else. */
const GRANTS = [
  'GM_getValue',
  'GM_setValue',
  'GM_deleteValue',
  'GM_addValueChangeListener',
  'unsafeWindow',
]

/**
 * Every page of Showdown's client: a battle opens on the page the player is on, often the home page,
 * and the add-on must hook the client before the battle's join comes (#178, ADR 0011).
 */
export const SHOWDOWN_CLIENT = 'https://play.pokemonshowdown.com/*'

export interface AddonBundle {
  /** One classic script: an IIFE with no import or export. */
  code: string
  /** Every module the bundle holds. */
  moduleIds: string[]
}

/** Bundles the add-on into one classic script, as scripts/gen5-built.ts bundles the unpacker. */
export async function bundleAddon(): Promise<AddonBundle> {
  const result = await build({
    configFile: false,
    root: ADDON_DIR,
    cacheDir: join(REPO_DIR, 'build', 'addon', 'vite-cache'),
    logLevel: 'warn',
    publicDir: false,
    build: {
      write: false,
      emptyOutDir: false,
      minify: false,
      lib: {
        entry: join(ADDON_DIR, 'main.ts'),
        formats: ['iife'],
        name: 'ingameReplayViewerAddon',
        fileName: () => ADDON_SCRIPT,
      },
    },
  })
  const outputs = Array.isArray(result) ? result : 'output' in result ? [result] : []
  const chunks = outputs.flatMap((each) => each.output).filter((file) => file.type === 'chunk')
  const [chunk] = chunks
  if (chunks.length !== 1 || chunk === undefined) {
    throw new Error(`live-addon: the add-on bundled into ${String(chunks.length)} scripts, not one`)
  }
  return { code: chunk.code, moduleIds: [...chunk.moduleIds] }
}

const LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i

/** Whether `name` is a host name of plain labels or an IPv4 address. */
function plainName(name: string): boolean {
  const labels = name.split('.')
  if (!labels.every((label) => LABEL.test(label))) return false
  if (!labels.every((label) => /^\d+$/.test(label))) return true
  return labels.length === 4 && labels.every((label) => Number(label) <= 255)
}

/** `value` when it is a plain host with an optional port (`name:port`, `a.b.c.d:port`, a bare
 * name), else undefined: no user, no path, no space, no IPv6. */
export function plainHost(value: string | undefined): string | undefined {
  const match = /^([^:]+)(?::(\d{1,5}))?$/.exec(value ?? '')
  if (match === null) return undefined
  const [, name = '', port] = match
  const portFits = port === undefined || (Number(port) >= 1 && Number(port) <= 65535)
  return portFits && plainName(name) ? value : undefined
}

/** The scheme a request came under: https when a proxy in front says so, else http. */
export function schemeOf(req: Pick<IncomingMessage, 'headers'>): 'http' | 'https' {
  const forwarded = req.headers['x-forwarded-proto']
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim()
  return first === 'https' ? 'https' : 'http'
}

/** One address of our live server: its page, the stand-in and Showdown's client beside it. */
export interface AddonAddress {
  pageOrigin: string
  practiceOrigin?: string
  clientOrigin?: string
}

export interface HeaderOptions {
  /** The origin of our live page, such as `http://192.0.2.10:5184`. */
  pageOrigin: string
  /** The origin of our stand-in for Showdown, for the practice battle. */
  practiceOrigin?: string
  /** The origin of Showdown's own client on the build machine (scripts/live-client-serve.ts). */
  clientOrigin?: string
  /** The origin of the viewer's own pages, where the Emerald live page runs (#193). */
  viewerOrigin?: string
  /** Other addresses of the same server (`--also`): each adds its page, stand-in and client. */
  also?: readonly AddonAddress[]
  /** Further origins of Showdown's own client (`--also-client`). */
  clientOrigins?: readonly string[]
  /** Whether the script also runs on every page of Showdown's own client. */
  showdown: boolean
  /** When the script was built, in ms: its version, so the manager takes a new build. */
  builtAt: number
}

/** `origin` when it is http or https with a plain host and nothing after it; else it throws. */
export function checkedOrigin(origin: string): string {
  const match = /^https?:\/\/(.*)$/.exec(origin)
  if (match?.[1] === undefined || plainHost(match[1]) === undefined) {
    throw new RangeError(`live-addon: "${origin}" is no origin of a plain host`)
  }
  return origin
}

/** The matches of one more address: its page, then its stand-in and client. */
function alsoMatches({ pageOrigin, practiceOrigin, clientOrigin }: AddonAddress): string[] {
  const matches = [`${checkedOrigin(pageOrigin)}/live/*`]
  for (const origin of [practiceOrigin, clientOrigin]) {
    if (origin !== undefined) matches.push(`${checkedOrigin(origin)}/*`)
  }
  return matches
}

/** The script's header: each address of ours, Showdown's client and five grants. */
export function addonHeader({
  pageOrigin,
  practiceOrigin,
  clientOrigin,
  viewerOrigin,
  also = [],
  clientOrigins = [],
  showdown,
  builtAt,
}: HeaderOptions): string {
  const matches = [`${checkedOrigin(pageOrigin)}/live/*`]
  if (viewerOrigin !== undefined) matches.push(`${checkedOrigin(viewerOrigin)}/live/*`)
  for (const origin of [practiceOrigin, clientOrigin]) {
    if (origin !== undefined) matches.push(`${checkedOrigin(origin)}/*`)
  }
  for (const address of also) matches.push(...alsoMatches(address))
  for (const origin of clientOrigins) matches.push(`${checkedOrigin(origin)}/*`)
  if (showdown) matches.push(SHOWDOWN_CLIENT)
  const tags = [
    ['name', 'Ingame Replay Viewer: live play'],
    ['namespace', 'ingame-replay-viewer'],
    ['version', `1.${String(Math.floor(builtAt / 1000))}`],
    ['description', 'Carries your Showdown battle to the viewer and your picks back to Showdown.'],
    ...[...new Set(matches)].map((match) => ['match', match]),
    ...GRANTS.map((grant) => ['grant', grant]),
    ['run-at', 'document-start'],
    ['inject-into', 'page'],
    ['noframes', ''],
  ]
  const lines = tags.map(([tag = '', value = '']) => `// @${tag.padEnd(12)}${value}`.trimEnd())
  return ['// ==UserScript==', ...lines, '// ==/UserScript==', ''].join('\n')
}
