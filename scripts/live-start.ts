// The start page of two windows on one PC (#247): `/start` on the client's server links your window
// and your friend's, and each link makes its window ready: a name, if it has none, and the sample
// teams, if its storage holds none. The friend's window is the client at a second port of the same
// host (scripts/live-client-serve.ts), where the add-on does not run. A name comes from our two or
// from the window's own cookie, never from the address.
import { toID } from '@pkmn/dex'

import { ADDON_SCRIPT, LIVE_PAGE_PATH } from '../src/web/practice/live-names.ts'
import { plainHost } from './live-addon.ts'
import { keptName, NAME_COOKIES, nameCookie } from './live-login.ts'
import { SEAT_NAMES, seatPageHtml, startPageHtml } from './live-start-pages.ts'

const START_PATH = '/start'
/** Each window's way into the client, on its own server. */
const SEAT_PATHS = { own: `${START_PATH}/you`, friend: `${START_PATH}/friend` } as const

/** Which of the two addresses a server is. */
export type Seat = keyof typeof SEAT_PATHS

export interface StartConfig {
  /** The seat of the server that answers. */
  readonly seat: Seat
  readonly friendPort: number
  /** The page server's port, which hands out the add-on. */
  readonly pagePort: number
  /** The page server's further addresses (`--also`), each an origin. */
  readonly also?: readonly string[]
  /** The page server serves Emerald's page too. */
  readonly emerald?: boolean
  /** The sample teams as lines of the clients' storage (scripts/live-team-line.ts). */
  readonly teamLines: readonly string[]
}

export interface StartRequest {
  readonly path: string
  readonly host: string | undefined
  readonly cookie: string | undefined
  /** The scheme the request came under (scripts/live-addon.ts); http by default. */
  readonly scheme?: 'http' | 'https'
}

export interface StartAnswer {
  readonly status: number
  /** `set-cookie` is a list, one entry per cookie. */
  readonly headers: Readonly<Record<string, string | string[]>> & {
    readonly 'set-cookie'?: string[]
  }
  readonly body: string
}

/** The friend's name: the one it has or would get, unless yours has the same ID; then the other of
 * our two. */
function friendName(own: string, friend: string): string {
  if (toID(friend) !== toID(own)) return friend
  return toID(own) === toID(SEAT_NAMES.friend) ? SEAT_NAMES.own : SEAT_NAMES.friend
}

/**
 * The cookies a window's way into the client sets. Both servers see both name cookies: a window
 * without a name gets its own of the two, and a friend's kept name with your ID becomes the other
 * of the two. Your kept name never changes.
 */
export function seatCookies(seat: Seat, cookie = ''): string[] {
  const kept = {
    own: keptName(cookie, NAME_COOKIES.own),
    friend: keptName(cookie, NAME_COOKIES.friend),
  }
  const own = kept.own || SEAT_NAMES.own
  const friend = friendName(own, kept.friend || SEAT_NAMES.friend)
  const set: string[] = []
  if (seat === 'own' && kept.own === '') set.push(nameCookie(NAME_COOKIES.own, own))
  const named = kept.friend !== ''
  if (named ? friend !== kept.friend : seat === 'friend') {
    set.push(nameCookie(NAME_COOKIES.friend, friend))
  }
  return set
}

const HTML = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }

function page(body: string, cookies: string[] = []): StartAnswer {
  const length = { 'content-length': String(Buffer.byteLength(body)) }
  const set = cookies.length === 0 ? {} : { 'set-cookie': cookies }
  return { status: 200, headers: { ...HTML, ...length, ...set }, body }
}

const NO_HOST: StartAnswer = {
  status: 400,
  headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  body: 'live: open the start page under the address of this server',
}

/** Where the add-on comes from for a start page at `name`: under https the page server's https
 * address of `--also`, the one of the same host if it names one; else its port over http. A page of
 * another host or scheme is the same script to the manager, which knows it by name and namespace. */
function addonOrigin(name: string, scheme: string, config: StartConfig): string {
  const secure = (config.also ?? []).filter((origin) => origin.startsWith('https://'))
  const named = secure.find((origin) => new URL(origin).hostname === name.toLowerCase())
  const https = scheme === 'https' ? (named ?? secure[0]) : undefined
  return https ?? `http://${name}:${String(config.pagePort)}`
}

/** The start page under the host the request names. The friend's window stays on http: a window of
 * its own is no mixed content. */
function startPage({ host, scheme = 'http' }: StartRequest, config: StartConfig): StartAnswer {
  const plain = plainHost(host)
  if (plain === undefined) return NO_HOST
  const name = plain.replace(/:\d+$/, '')
  return page(
    startPageHtml({
      own: SEAT_PATHS.own,
      friend: `http://${name}:${String(config.friendPort)}${SEAT_PATHS.friend}`,
      addon: `${addonOrigin(name, scheme, config)}${LIVE_PAGE_PATH}${ADDON_SCRIPT}`,
      emerald: config.emerald === true,
    }),
  )
}

/** The answer of the server of `config` to a GET or HEAD for one of the start's paths; undefined
 * for any other path, which is the client's. */
export function answerStart(request: StartRequest, config: StartConfig): StartAnswer | undefined {
  if (request.path === START_PATH && config.seat === 'own') {
    return startPage(request, config)
  }
  if (request.path !== SEAT_PATHS[config.seat]) return undefined
  return page(seatPageHtml(config.teamLines), seatCookies(config.seat, request.cookie))
}
