import { runInNewContext } from 'node:vm'

import { describe, expect, it } from 'vitest'

import { NAME_COOKIES } from './live-login.ts'
import { answerStart, seatCookies, type StartConfig } from './live-start.ts'

const own = (name: string) => `${NAME_COOKIES.own}=${name}`
const friend = (name: string) => `${NAME_COOKIES.friend}=${name}`
/** The cookies of a `Set-Cookie` list as `name=value` pairs, without their rules. */
const pairs = (set: readonly string[]) => set.map((cookie) => cookie.split(';')[0])

describe('the names of the two windows', () => {
  it('gives each window without a name its own of the two', () => {
    expect(pairs(seatCookies('own', undefined))).toEqual([own('Red')])
    expect(pairs(seatCookies('friend', undefined))).toEqual([friend('Blue')])
  })

  it('sets the cookie with the rules of the login’s own', () => {
    expect(seatCookies('own', undefined)).toEqual([
      `${own('Red')}; Path=/; HttpOnly; SameSite=Strict`,
    ])
  })

  it('keeps a kept name', () => {
    const both = `${own('Alice')}; ${friend('Bob')}`
    expect(seatCookies('own', both)).toEqual([])
    expect(seatCookies('friend', both)).toEqual([])
    expect(seatCookies('own', own('Alice'))).toEqual([])
  })

  it('gives the friend the other of the two names when both have the same ID', () => {
    expect(pairs(seatCookies('friend', own('blue')))).toEqual([friend('Red')])
    expect(pairs(seatCookies('friend', `${own('Red')}; ${friend('r e d')}`))).toEqual([
      friend('Blue'),
    ])
    expect(pairs(seatCookies('friend', `${own('Al')}; ${friend('al')}`))).toEqual([friend('Blue')])
    // Your link changes the friend's kept name too, and yours stays.
    expect(pairs(seatCookies('own', `${own('Blue')}; ${friend('Blue')}`))).toEqual([friend('Red')])
    // Your window has no name yet and the friend took yours.
    expect(pairs(seatCookies('own', friend('Red')))).toEqual([own('Red'), friend('Blue')])
  })

  it('takes a cookie with Practice Foe’s name or no letter for no name', () => {
    expect(pairs(seatCookies('own', own('Practice%20Foe')))).toEqual([own('Red')])
    expect(pairs(seatCookies('friend', friend('%21')))).toEqual([friend('Blue')])
  })
})

const CONFIG: StartConfig = {
  seat: 'own',
  friendPort: 5188,
  pagePort: 5184,
  teamLines: ['gen5ou]A|x', 'gen9ou]B </script>|y'],
}
const FRIEND: StartConfig = { ...CONFIG, seat: 'friend' }
const at = (path: string, config = CONFIG, host = '192.0.2.10:5189', cookie?: string) =>
  answerStart({ path, host, cookie }, config)

describe('the start page', () => {
  it('links both windows, the friend’s at its own port of the same host', () => {
    const answer = at('/start')
    expect(answer?.status).toBe(200)
    expect(answer?.headers['cache-control']).toBe('no-store')
    expect(answer?.headers['content-type']).toBe('text/html; charset=utf-8')
    expect(answer?.headers['set-cookie']).toBeUndefined()
    const body = answer?.body ?? ''
    expect(body).toContain('href="/start/you"')
    expect(body).toContain('href="http://192.0.2.10:5188/start/friend"')
    expect(body).toContain('>Your window</a>')
    expect(body).toContain('>Your friend’s window</a>')
    expect(body).toContain('href="http://192.0.2.10:5184/live/addon.user.js"')
    for (const words of ['Red', 'Blue', 'Find a user', 'Challenge', '[Gen 5] OU', 'Accept']) {
      expect(body).toContain(words)
    }
    expect(body).toContain('Play in Black 2')
    expect(body).not.toContain('Emerald')
    // Scene: Gen 5's Random Battle takes neither a paste nor a lead (#269).
    expect(body).toContain('You can also choose [Gen 5] Random Battle, which needs no team.')
    expect(body).toContain('A Random Battle has no lead to pick.')
  })

  // Scene: the page server serves Emerald's page too, so a Gen 9 battle gets its button.
  it('names Emerald and its format beside Black 2 where the page server serves both', () => {
    const body = at('/start', { ...CONFIG, emerald: true })?.body ?? ''
    expect(body).toContain('You play your battle in Black 2 or in Emerald.')
    expect(body).toContain('Choose the format [Gen 5] OU for Black 2 or [Gen 9] OU for Emerald')
    expect(body).toContain('Press “Play in Black 2” (or “Play in Emerald”) over the scene')
    // Scene: Random Battles and Random Doubles take neither a paste nor a lead (#258, #269).
    expect(body).toContain(
      'You can also choose a format that needs no team: [Gen 5] Random Battle for Black 2, or [Gen 9] Random Battle, [Gen 9] Random Doubles Battle or [Gen 8] Random Battle for Emerald.',
    )
    expect(body).toContain('A Random Battle has no lead to pick.')
  })

  // Scene: somebody who tried an earlier add-on reads the steps from the top (test of stage 3).
  it('asks for the add-on again, opens the windows next and ends at the player’s own picks', () => {
    const body = at('/start')?.body ?? ''
    const steps = [...body.matchAll(/<li>([^]*?)<\/li>/g)].map(([, step]) =>
      (step ?? '').replaceAll(/<[^>]*>/g, ''),
    )
    expect(steps).toHaveLength(7)
    expect(steps[0]).toBe(
      'Install the add-on, also if you have one from an earlier day. You need a userscript manager such as Violentmonkey.',
    )
    expect(steps[1]).toBe(
      'Open both windows with the two links above. If one was open already, reload it. A larger window shows the battle larger, so make yours as large as you like. Your friend’s window plays on Showdown as always.',
    )
    expect(steps[4]).toContain('press “Accept”')
    expect(steps[5]).toBe(
      'With a team, click in both windows the Pokémon that leads. A Random Battle has no lead to pick. Press “Play in Black 2” over the scene in your window. The page asks for your game file the first time.',
    )
    expect(steps[6]).toBe(
      'Pick your moves in the game or on Showdown’s buttons, whichever you see.',
    )
  })

  // Scene: the client opened over https behind a proxy, for Emerald's frame (#248). The friend's
  // window stays on http; the add-on comes from the page server's https address.
  it('links the add-on at the page server’s https address under an https address', () => {
    const also = ['http://192.0.2.10:5184', 'https://other.example', 'https://name.example:8448']
    const secure = (config: StartConfig, scheme: 'http' | 'https', host = 'name.example:8450') =>
      answerStart({ path: '/start', host, cookie: undefined, scheme }, config)?.body ?? ''
    const body = secure({ ...CONFIG, also }, 'https')
    expect(body).toContain('href="/start/you"')
    expect(body).toContain('href="http://name.example:5188/start/friend"')
    expect(body).toContain('href="https://name.example:8448/live/addon.user.js"')
    // No https address of this name: the first one named.
    expect(secure({ ...CONFIG, also }, 'https', 'third.example')).toContain(
      'href="https://other.example/live/addon.user.js"',
    )
    // None over https at all, or a page over http: the page server's port as before.
    const plain = 'href="http://name.example:5184/live/addon.user.js"'
    expect(secure(CONFIG, 'https')).toContain(plain)
    expect(secure({ ...CONFIG, also: ['http://192.0.2.10:5184'] }, 'https')).toContain(plain)
    expect(secure({ ...CONFIG, also }, 'http')).toContain(plain)
  })

  it('asks nothing of another host', () => {
    const body = at('/start')?.body ?? ''
    const addresses = [...body.matchAll(/(?:https?:)?\/\/[^\s"'<>)]+/g)].map(([url]) => url)
    expect(addresses.filter((url) => !url.startsWith('http://192.0.2.10:'))).toEqual([])
    expect(body).not.toMatch(/<(?:link|img|iframe)\b|<script[^>]*\ssrc=/)
  })

  it('refuses a host that is no plain name', () => {
    for (const host of ['', 'a"><b>:5189', 'a/b:5189']) {
      expect(at('/start', CONFIG, host)?.status).toBe(400)
    }
  })

  it('is your window’s server’s alone, as each seat’s page is', () => {
    expect(at('/start', FRIEND)).toBeUndefined()
    expect(at('/start/you', FRIEND)).toBeUndefined()
    expect(at('/start/friend')).toBeUndefined()
    for (const path of ['/', '/start/', '/start/red', '/startx']) {
      expect(at(path)).toBeUndefined()
    }
  })
})

describe('a window’s way into the client', () => {
  it('names the window, gives it the sample teams if it holds none and opens the client', () => {
    const answer = at('/start/friend', FRIEND)
    expect(pairs(answer?.headers['set-cookie'] ?? [])).toEqual([friend('Blue')])
    expect(answer?.headers['cache-control']).toBe('no-store')
    const script = /<script>([^]*?)<\/script>/.exec(answer?.body ?? '')?.[1] ?? ''
    expect(answer?.body).not.toContain('</script>|y')
    expect(run(script, {})).toEqual({
      kept: { showdown_teams: 'gen5ou]A|x\ngen9ou]B </script>|y' },
      to: '/',
    })
  })

  it('never overwrites teams the window holds', () => {
    const script = /<script>([^]*?)<\/script>/.exec(at('/start/you')?.body ?? '')?.[1] ?? ''
    expect(run(script, { showdown_teams: 'gen5ou]Mine|z' }).kept).toEqual({
      showdown_teams: 'gen5ou]Mine|z',
    })
  })

  it('opens the client when the browser refuses its storage', () => {
    const script = /<script>([^]*?)<\/script>/.exec(at('/start/you')?.body ?? '')?.[1] ?? ''
    expect(run(script, undefined).to).toBe('/')
  })

  it('sets no cookie where both names are kept', () => {
    const cookie = `${own('Alice')}; ${friend('Bob')}`
    expect(
      at('/start/you', CONFIG, '192.0.2.10:5189', cookie)?.headers['set-cookie'],
    ).toBeUndefined()
  })
})

/** Runs a seat page's script with `stored` as the window's storage (none: the browser refuses). */
function run(script: string, stored: Record<string, string> | undefined) {
  const kept = { ...stored }
  let to = ''
  const localStorage = {
    getItem: (key: string) => kept[key] ?? null,
    setItem: (key: string, value: string) => {
      kept[key] = value
    },
  }
  const location = {
    replace: (url: string) => {
      to = url
    },
  }
  const refused = {
    get localStorage(): never {
      throw new Error('refused')
    },
  }
  const scope = stored === undefined ? refused : { localStorage }
  // The page's own script, as the browser would run it.
  runInNewContext(script, { window: scope, location })
  return { kept, to }
}
