import { createVerify, generateKeyPairSync } from 'node:crypto'
import type { KeyObject } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { answerLogin, LOGIN_BODY_LIMIT, serveLogin, signedAssertion } from './live-login.ts'
import type { LoginRequest } from './live-login.ts'
import { SIGN_IN_ALGORITHM } from './live-server.ts'

const run = generateKeyPairSync('rsa', { modulusLength: 2048 })
const other = generateKeyPairSync('rsa', { modulusLength: 2048 })

/** The clock of these specs, a millisecond before a second's edge: the date in an assertion holds
 * whole seconds, so a running clock can read a second more than the date just signed. */
const NOW = 1_800_000_000_999
beforeAll(() => {
  vi.setSystemTime(NOW)
})
afterAll(() => {
  vi.useRealTimers()
})

const SET_COOKIE = 'irv-showdown-name=ash; Path=/; HttpOnly; SameSite=Strict'
const CLEAR_COOKIE = 'irv-showdown-name=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict'
const TEXT = { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }

/** A login request as both clients post it: a form body, the cookie header if any. */
const posted = (form: Record<string, string>, cookie?: string): LoginRequest => ({
  method: 'POST',
  query: '',
  body: new URLSearchParams(form).toString(),
  cookie,
})

/** The fields of a signed assertion, and whether it verifies with `key`'s public half. */
function opened(assertion: string, key: KeyObject = run.publicKey) {
  const [data = '', signature = ''] = assertion.split(';')
  const [challenge, id, userType, date, host, ...rest] = data.split(',')
  const pem = key.export({ type: 'spki', format: 'pem' })
  const verifies = createVerify(SIGN_IN_ALGORITHM).update(data).verify(pem, signature, 'hex')
  return { challenge, id, userType, date, host, rest, verifies }
}

const forAsh = (challenge: string) => ({
  challenge,
  id: 'ash',
  userType: '2',
  date: '1800000000',
  host: 'localhost',
  rest: [],
  verifies: true,
})

describe('the signed assertion', () => {
  it('verifies with the public half and names the challenge, the ID, type 2, now and the host', () => {
    const assertion = signedAssertion('0a1b2c3d', 'Ash', run.privateKey)
    expect(opened(assertion)).toEqual(forAsh('0a1b2c3d'))
    expect(opened(assertion, other.publicKey).verifies).toBe(false)
  })
})

describe('the login stand-in’s acts', () => {
  it('names nobody at upkeep without the cookie', () => {
    const answer = answerLogin(posted({ act: 'upkeep', challstr: '4|0a1b2c3d' }), run.privateKey)
    expect(answer).toEqual({
      status: 200,
      headers: TEXT,
      body: ']{"loggedin":false,"username":""}',
    })
  })

  it('signs the cookie’s name for each new challenge at upkeep', () => {
    for (const challenge of ['0a1b2c3d', 'ffee0011']) {
      const request = posted(
        { act: 'upkeep', challstr: `4|${challenge}` },
        'a=1; irv-showdown-name=ash',
      )
      const answer = answerLogin(request, run.privateKey)
      expect(answer.status).toBe(200)
      expect(answer.headers).toEqual(TEXT)
      expect(answer.body.startsWith(']')).toBe(true)
      const json = JSON.parse(answer.body.slice(1)) as Record<string, string>
      expect({ loggedin: json.loggedin, username: json.username }).toEqual({
        loggedin: false,
        username: 'ash',
      })
      expect(opened(json.assertion ?? '')).toEqual(forAsh(challenge))
    }
  })

  it('answers getassertion with the bare assertion and keeps the ID in a cookie', () => {
    const request = posted({ act: 'getassertion', userid: 'ash', challstr: '4|0a1b2c3d' })
    const answer = answerLogin(request, run.privateKey)
    expect(answer.status).toBe(200)
    expect(answer.headers).toEqual({ ...TEXT, 'set-cookie': SET_COOKIE })
    expect(opened(answer.body)).toEqual(forAsh('0a1b2c3d'))
  })

  it('keeps the typed name in the cookie when its ID is the posted one', () => {
    const request = posted({
      act: 'getassertion',
      userid: 'practiceplayer',
      name: 'Practice Player',
      challstr: '4|0a1b2c3d',
    })
    const answer = answerLogin(request, run.privateKey)
    expect(answer.headers['set-cookie']).toBe(
      'irv-showdown-name=Practice%20Player; Path=/; HttpOnly; SameSite=Strict',
    )
    expect(opened(answer.body).id).toBe('practiceplayer')
  })

  it('keeps the ID when the name does not fit the ID or Showdown’s rules', () => {
    const names = ['Someone Else', 'Pra|ctice Player', 'Practice,Player', 'Practice;Player']
    names.push('Practice Player Number One')
    for (const name of names) {
      const form = { act: 'getassertion', userid: 'practiceplayer', name, challstr: '4|0a1b2c3d' }
      const cookie = answerLogin(posted(form), run.privateKey).headers['set-cookie']
      expect(cookie).toBe('irv-showdown-name=practiceplayer; Path=/; HttpOnly; SameSite=Strict')
    }
  })

  it('answers upkeep with the typed name and signs its ID', () => {
    const request = posted(
      { act: 'upkeep', challstr: '4|0a1b2c3d' },
      'irv-showdown-name=Practice%20Player',
    )
    const json = JSON.parse(answerLogin(request, run.privateKey).body.slice(1)) as {
      username: string
      assertion: string
    }
    expect(json.username).toBe('Practice Player')
    expect(opened(json.assertion).id).toBe('practiceplayer')
  })

  it('takes a broken, foe or too long cookie for nobody or the ID, and a bare ID as before', () => {
    const upkeep = (cookie: string) =>
      JSON.parse(
        answerLogin(
          posted({ act: 'upkeep', challstr: '4|0a1b2c3d' }, cookie),
          run.privateKey,
        ).body.slice(1),
      ) as { username: string }
    expect(upkeep('irv-showdown-name=%E0%A4%A').username).toBe('')
    expect(upkeep('irv-showdown-name=Practice%20Foe').username).toBe('')
    expect(upkeep('irv-showdown-name=Practice%20Player%20Number%20One').username).toBe(
      'practiceplayernumberone',
    )
    expect(upkeep('irv-showdown-name=ash').username).toBe('ash')
  })

  it('signs the challenge alone when the old client adds fields of its own after it', () => {
    const challstr = '4|0a1b2c3d|7201x9003x1x24'
    const given = answerLogin(
      posted({ act: 'getassertion', userid: 'ash', challstr }),
      run.privateKey,
    )
    expect(opened(given.body).challenge).toBe('0a1b2c3d')
    const kept = answerLogin(
      posted({ act: 'upkeep', challstr }, 'irv-showdown-name=ash'),
      run.privateKey,
    )
    const { assertion } = JSON.parse(kept.body.slice(1)) as { assertion: string }
    expect(opened(assertion).challenge).toBe('0a1b2c3d')
  })

  it('refuses an empty ID, Practice Foe’s and a missing challenge as an invalid name', () => {
    const refusals = [
      { act: 'getassertion', userid: '', challstr: '4|0a1b2c3d' },
      { act: 'getassertion', userid: '-', challstr: '4|0a1b2c3d' },
      { act: 'getassertion', userid: 'practicefoe', challstr: '4|0a1b2c3d' },
      { act: 'getassertion', userid: 'ash' },
    ].map((form) => answerLogin(posted(form), run.privateKey))
    for (const answer of refusals) {
      expect(answer.status).toBe(200)
      expect(answer.headers).toEqual(TEXT)
      expect(answer.body).toMatch(/^;;[A-Z].+\.$/)
    }
  })

  it('takes Practice Foe’s ID or an empty one from the cookie as no name', () => {
    for (const cookie of ['irv-showdown-name=practicefoe', 'irv-showdown-name=']) {
      const answer = answerLogin(
        posted({ act: 'upkeep', challstr: '4|0a1b2c3d' }, cookie),
        run.privateKey,
      )
      expect(answer.body).toBe(']{"loggedin":false,"username":""}')
    }
  })

  it('clears the cookie at logout', () => {
    const answer = answerLogin(
      posted({ act: 'logout', userid: 'ash' }, 'irv-showdown-name=ash'),
      run.privateKey,
    )
    expect(answer).toEqual({
      status: 200,
      headers: { ...TEXT, 'set-cookie': CLEAR_COOKIE },
      body: ']{}',
    })
  })

  it('lists no uploaded teams, posted or asked in the query', () => {
    const query: LoginRequest = {
      method: 'GET',
      query: '?act=getteams',
      body: '',
      cookie: undefined,
    }
    for (const request of [posted({ act: 'getteams' }), query]) {
      expect(answerLogin(request, run.privateKey)).toEqual({
        status: 200,
        headers: TEXT,
        body: ']{"teams":[]}',
      })
    }
  })

  it('answers any other act with an error', () => {
    for (const form of [{ act: 'login', name: 'ash', pass: 'x' }, { act: 'register' }, {}]) {
      expect(answerLogin(posted(form), run.privateKey)).toEqual({
        status: 200,
        headers: TEXT,
        body: ']{"error":"This build machine has no accounts."}',
      })
    }
  })

  it('refuses a body over 4 KB and a method other than GET and POST', () => {
    const long = posted({ act: 'upkeep', challstr: `4|${'a'.repeat(LOGIN_BODY_LIMIT)}` })
    expect(LOGIN_BODY_LIMIT).toBe(4096)
    expect(answerLogin(long, run.privateKey).status).toBe(413)
    const put = { ...posted({ act: 'upkeep' }), method: 'PUT' }
    expect(answerLogin(put, run.privateKey)).toMatchObject({
      status: 405,
      headers: { allow: 'GET, POST' },
    })
  })
})

describe('the login stand-in on a server', () => {
  const server = createServer(serveLogin(run.privateKey))
  const listening = new Promise<string>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve(
        `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/~~local/action.php`,
      )
    })
  })
  afterAll(() => {
    server.close()
  })

  const post = async (body: string, headers: Record<string, string> = {}) =>
    fetch(await listening, {
      method: 'POST',
      body,
      headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    })

  it('reads the form and the cookie of a request', async () => {
    const answer = await post('act=getassertion&userid=ash&challstr=4%7C0a1b2c3d')
    expect(answer.status).toBe(200)
    expect(answer.headers.get('set-cookie')).toBe(SET_COOKIE)
    expect(opened(await answer.text()).challenge).toBe('0a1b2c3d')
    const kept = await post('act=upkeep&challstr=4%7Cffee0011', { cookie: 'irv-showdown-name=ash' })
    expect(JSON.parse((await kept.text()).slice(1))).toMatchObject({ username: 'ash' })
    const teams = await fetch(`${await listening}?act=getteams`)
    expect(await teams.text()).toBe(']{"teams":[]}')
  })

  it('refuses a body over 4 KB as it arrives', async () => {
    const answer = await post(`act=upkeep&challstr=${'a'.repeat(LOGIN_BODY_LIMIT)}`)
    expect(answer.status).toBe(413)
    expect((await post('act=upkeep')).status).toBe(200)
  })
})
