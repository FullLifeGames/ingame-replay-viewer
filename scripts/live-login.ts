// The login stand-in for Showdown's own client on the build machine (#185). Both clients post their
// login acts to `/~~<server id>/action.php` on their own origin; Showdown's login server is not
// there, so this module answers them: it signs the chosen name with the local server's key
// (scripts/live-server.ts), as the server checks it (server/users.ts, validateToken, at the pin),
// and a cookie keeps the name for a reload: the typed name when both clients post it (edit rules
// E8 and E8b) and it fits its ID, else the ID. Practice Foe (scripts/live-opponent.ts) signs its
// name here too. There are no accounts and no passwords: any other act answers with an error.
import { createSign } from 'node:crypto'
import type { KeyObject } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

import { toID } from '@pkmn/dex'

import { PRACTICE_FOE } from '../src/web/practice/live-names.ts'
import { SIGN_IN_ALGORITHM } from './live-server.ts'

/** The host a signed name is for; the server checks it only against a list it does not have. */
const SIGNED_HOST = 'localhost'
/** The user type of a registered name (server/users.ts at the pin); it lets a player chat in a
 * battle. */
const REGISTERED = '2'

/** The largest body of a login request; a larger one is refused before it is read whole. */
export const LOGIN_BODY_LIMIT = 4096

/** The cookie that keeps the signed name, so a reloaded tab takes its name back. Cookies do not
 * know ports, so the client's second address (#247, scripts/live-client-serve.ts) keeps its name
 * under a cookie of its own. */
export const NAME_COOKIES = {
  own: 'irv-showdown-name',
  friend: 'irv-showdown-friend-name',
} as const
const COOKIE_RULES = 'Path=/; HttpOnly; SameSite=Strict'

/** The `Set-Cookie` that keeps `name` under `cookie`. */
export const nameCookie = (cookie: string, name: string): string =>
  `${cookie}=${encodeURIComponent(name)}; ${COOKIE_RULES}`

const NO_ACCOUNTS = 'This build machine has no accounts.'
const EMPTY_NAME = 'A name needs at least one letter or digit.'
const FOE_NAME = `${PRACTICE_FOE} plays the practice battles. Choose another name.`
const NO_CHALLENGE = 'The server has sent no challenge yet. Try again in a moment.'

/**
 * The assertion for the connection's `challenge` that names `name` as registered now, signed with
 * `key`: `challenge,id,type,date,host;signature`, as the server reads it.
 */
export function signedAssertion(challenge: string, name: string, key: KeyObject): string {
  const seconds = String(Math.floor(Date.now() / 1000))
  const data = [challenge, toID(name), REGISTERED, seconds, SIGNED_HOST].join(',')
  return `${data};${createSign(SIGN_IN_ALGORITHM).update(data).sign(key, 'hex')}`
}

/** A login request: its method, the query of its address, its body and its cookie header. */
export interface LoginRequest {
  readonly method: string
  readonly query: string
  readonly body: string
  readonly cookie: string | undefined
}

export interface LoginAnswer {
  readonly status: number
  readonly headers: Readonly<Record<string, string>>
  readonly body: string
}

const TEXT = { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
const TOO_LARGE: LoginAnswer = { status: 413, headers: { ...TEXT, connection: 'close' }, body: '' }
const NOT_ALLOWED: LoginAnswer = { status: 405, headers: { ...TEXT, allow: 'GET, POST' }, body: '' }

const text = (body: string, cookie?: string): LoginAnswer => ({
  status: 200,
  headers: cookie === undefined ? TEXT : { ...TEXT, 'set-cookie': cookie },
  body,
})

/** A JSON answer as both clients read it: `]` and then the JSON. */
const json = (value: object, cookie?: string): LoginAnswer =>
  text(`]${JSON.stringify(value)}`, cookie)

/** The challenge of a `challstr`: the field after the key's ID (`<key id>|<challenge>`), or the
 * whole text without one. The old client's jQuery (js/lib/jquery-2.2.4.min.js at the pin) adds a
 * `|` and fields of its own after the challenge, which the challenge never holds. */
function challengeOf(params: URLSearchParams): string {
  const fields = (params.get('challstr') ?? '').split('|')
  return (fields.length > 1 ? fields[1] : fields[0]) ?? ''
}

/** Why an ID cannot be signed, or none. */
function refusalOf(id: string): string | undefined {
  if (id === '') return EMPTY_NAME
  if (id === toID(PRACTICE_FOE)) return FOE_NAME
  return undefined
}

/** Showdown's longest name. */
const NAME_LIMIT = 18

/** Whether `name` can stand for `id` at the server: its ID is `id`, it holds no character the
 * server splits a message on, and it is no longer than the server allows. */
const fitsId = (name: string, id: string) =>
  toID(name) === id && !/[|,;]/.test(name) && name.length <= NAME_LIMIT

/** The name the cookie `key` keeps in a request's `cookie` header, '' for none or one that cannot be signed: the typed name when it
 * fits its ID, else the ID. A bare ID from an older cookie is a name too. */
export function keptName(cookie: string, key: string): string {
  const prefix = `${key}=`
  const kept = cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
  let name: string
  try {
    name = decodeURIComponent(kept?.slice(prefix.length) ?? '')
  } catch {
    return ''
  }
  const id = toID(name)
  if (refusalOf(id) !== undefined) return ''
  return fitsId(name, id) ? name : id
}

/** At each new challenge: the kept name signed for it, or nobody. */
function upkeep(params: URLSearchParams, { cookie, name: own, key }: Asked): LoginAnswer {
  const name = keptName(cookie, own)
  const challenge = challengeOf(params)
  if (name === '' || challenge === '') return json({ loggedin: false, username: '' })
  const assertion = signedAssertion(challenge, name, key)
  return json({ loggedin: false, username: name, assertion })
}

/** At "Choose name": the bare assertion and the cookie, or `;;` and the reason. */
function getAssertion(params: URLSearchParams, { name, key }: Asked): LoginAnswer {
  const id = toID(params.get('userid') ?? '')
  const challenge = challengeOf(params)
  const refusal = refusalOf(id) ?? (challenge === '' ? NO_CHALLENGE : undefined)
  if (refusal !== undefined) return text(`;;${refusal}`)
  const typed = params.get('name') ?? ''
  const kept = fitsId(typed, id) ? typed : id
  return text(signedAssertion(challenge, id, key), nameCookie(name, kept))
}

/** What an act reads beside the form: the request's cookies, the name cookie of this address and
 * the server's key. */
interface Asked {
  readonly cookie: string
  readonly name: string
  readonly key: KeyObject
}

type Act = (params: URLSearchParams, asked: Asked) => LoginAnswer

/** The acts the stand-in knows. Both clients ask for the uploaded teams after a name; there are
 * none, and an answer without the list breaks them. */
const ACTS = new Map<string, Act>([
  ['upkeep', upkeep],
  ['getassertion', getAssertion],
  [
    'logout',
    (_params, { name }) => json({}, `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict`),
  ],
  ['getteams', () => json({ teams: [] })],
])

/** The answer to a login request at the address whose name cookie is `name`: a POST carries its
 * form in the body, a GET in its query. */
export function answerLogin(
  request: LoginRequest,
  key: KeyObject,
  name: string = NAME_COOKIES.own,
): LoginAnswer {
  if (request.method !== 'GET' && request.method !== 'POST') return NOT_ALLOWED
  if (Buffer.byteLength(request.body) > LOGIN_BODY_LIMIT) return TOO_LARGE
  const params = new URLSearchParams(request.method === 'POST' ? request.body : request.query)
  const act = ACTS.get(params.get('act') ?? '')
  const asked = { cookie: request.cookie ?? '', name, key }
  return act === undefined ? json({ error: NO_ACCOUNTS }) : act(params, asked)
}

/** The request's body, or none once it grows past the limit; the rest is read and dropped. */
function readBody(request: IncomingMessage): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    if (Number(request.headers['content-length'] ?? 0) > LOGIN_BODY_LIMIT) resolve(undefined)
    const chunks: Buffer[] = []
    let size = 0
    request.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > LOGIN_BODY_LIMIT) resolve(undefined)
      else chunks.push(chunk)
    })
    request.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    request.on('error', reject)
  })
}

/** The query of a request's address, from its `?` on. */
const queryOf = (url = ''): string => (url.includes('?') ? url.slice(url.indexOf('?')) : '')

/** The login request a Node request with this body makes. */
const loginRequest = (request: IncomingMessage, body: string): LoginRequest => ({
  method: request.method ?? '',
  query: queryOf(request.url),
  body,
  cookie: request.headers.cookie,
})

/** The stand-in as a request handler for a Node server, which mounts it at the login's path. */
export function serveLogin(
  key: KeyObject,
  name: string = NAME_COOKIES.own,
): (request: IncomingMessage, response: ServerResponse) => void {
  return (request, response) => {
    readBody(request).then(
      (body) => {
        const answer =
          body === undefined ? TOO_LARGE : answerLogin(loginRequest(request, body), key, name)
        response.writeHead(answer.status, answer.headers).end(answer.body)
      },
      () => response.destroy(),
    )
  }
}
