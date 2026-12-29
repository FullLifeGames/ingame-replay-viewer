import { Script } from 'node:vm'

import { beforeAll, describe, expect, it } from 'vitest'

import { RELAY_KEYS } from '../src/live/relay.ts'
import { inRoom, JOIN, MOVE, ROOM } from '../src/web/addon/testing.ts'
import {
  addonHeader,
  type AddonBundle,
  bundleAddon,
  plainHost,
  SHOWDOWN_CLIENT,
} from './live-addon.ts'

const GRANTS = [
  'GM_getValue',
  'GM_setValue',
  'GM_deleteValue',
  'GM_addValueChangeListener',
  'unsafeWindow',
]

type Listener = (key: string, old: unknown, value: unknown, remote: boolean) => void

/**
 * The script manager's storage as Violentmonkey offers it: five globals for each tab. A tab's own
 * write wakes its listeners too, with `remote` false.
 */
function managerOf() {
  const values = new Map<string, unknown>()
  const listeners: { tab: object; key: string; listener: Listener }[] = []
  const notify = (tab: object, key: string, old: unknown, value: unknown) => {
    for (const each of listeners.filter((entry) => entry.key === key)) {
      each.listener(key, old, value, each.tab !== tab)
    }
  }
  const globals = () => {
    const tab = {}
    return {
      GM_getValue: (key: string) => values.get(key),
      GM_setValue: (key: string, value: unknown) => {
        const old = values.get(key)
        values.set(key, structuredClone(value))
        notify(tab, key, old, value)
      },
      GM_deleteValue: (key: string) => {
        const old = values.get(key)
        values.delete(key)
        notify(tab, key, old, undefined)
      },
      GM_addValueChangeListener: (key: string, listener: Listener) =>
        listeners.push({ tab, key, listener }),
    }
  }
  return { values, globals }
}

interface FakeClient {
  receive(text: string): void
  send(text: string, room: string): void
}

/**
 * Runs the built script as a classic script in a tab of its own at `path`, with `parts` on its
 * window; a tab with `mark` is our live page.
 */
function runTab(
  code: string,
  manager: ReturnType<typeof managerOf>,
  { path, mark = false }: { path: string; mark?: boolean },
  parts: object = {},
) {
  const window: Record<string, unknown> = {
    document: {
      readyState: 'complete',
      contentType: 'text/html',
      querySelector: (selectors: string) =>
        mark && selectors.includes('irv-live-page') ? {} : null,
    },
    location: { pathname: path },
    setInterval,
    clearInterval,
    addEventListener: () => undefined,
    dispatchEvent: () => true,
    ...parts,
  }
  new Script(code).runInNewContext({ ...manager.globals(), unsafeWindow: window, Event })
  return window
}

interface PageApi {
  join(): void
  battle(): unknown
  choose(choice: string): number
}

describe('the add-on’s script', () => {
  let bundle: AddonBundle = { code: '', moduleIds: [] }

  beforeAll(async () => {
    bundle = await bundleAddon()
  }, 60_000)

  it('bundles no dex', () => {
    expect(bundle.moduleIds.some((id) => id.endsWith('src/web/addon/main.ts'))).toBe(true)
    expect(bundle.moduleIds.some((id) => id.endsWith('src/live/relay.ts'))).toBe(true)
    const heavy = bundle.moduleIds.filter((id) =>
      /@pkmn[/\\](?:dex|client)|src[/\\]script[/\\]drops/.test(id),
    )
    expect(heavy).toEqual([])
    // 32 KB on 05.12.2026, 76 KB with the battle room's view on 24.12.2026 (#247), 97 KB
    // with the late button and a Cancel on 26.12.2026 (#260), 116 KB with the larger frame on
    // 29.12.2026 (#268), and room to grow.
    expect(bundle.code.length).toBeLessThan(132_000)
  })

  it('names no network, no cookie and no site storage', () => {
    expect(bundle.code).not.toMatch(
      /fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|cookie|localStorage|sessionStorage|indexedDB|\bimport\(|\beval\(|new Function/,
    )
  })

  /** A Showdown tab at `path` with the old client, and our live page, on one manager. */
  function tabsAt(path: string) {
    const manager = managerOf()
    const received: string[] = []
    const sent: string[][] = []
    const app: FakeClient = {
      receive: (text) => received.push(text),
      send: (text, room) => sent.push([text, room]),
    }
    runTab(bundle.code, manager, { path }, { app })
    const page = runTab(bundle.code, manager, { path: '/live/', mark: true })
    return { manager, received, sent, app, addon: page.irvAddon as PageApi }
  }

  // Scene: the player's Showdown tab gets its battle, our page presses "Join my battle" and then a
  // move: the battle reaches our page through the store, and the move reaches the client.
  it('runs as one classic script', () => {
    expect(bundle.code).not.toMatch(/^\s*(import|export)\b/m)
    const { manager, received, sent, app, addon } = tabsAt(`/${ROOM}`)
    app.receive(inRoom(JOIN))
    app.receive(inRoom(MOVE))
    expect(manager.values.has(RELAY_KEYS.battle)).toBe(false)
    addon.join()
    expect(received).toEqual([inRoom(JOIN), inRoom(MOVE)])
    expect(manager.values.get(RELAY_KEYS.battle)).toMatchObject({ room: ROOM })
    expect(addon.battle()).toMatchObject({ messages: [JOIN, MOVE], state: 'playing' })
    addon.choose('move 1|7')
    expect(sent).toEqual([['/choose move 1|7', ROOM]])
  })

  // Scene: the player sits on Showdown's home page when their battle opens.
  it('follows the battle in a Showdown tab at the home page', () => {
    const { manager, app, addon } = tabsAt('/')
    addon.join()
    app.receive('>lobby\n|c| Carol|hi')
    app.receive(inRoom(JOIN))
    app.receive(inRoom(MOVE))
    expect(manager.values.get(RELAY_KEYS.battle)).toMatchObject({
      room: ROOM,
      messages: [JOIN, MOVE],
    })
  })
})

describe('the add-on’s header', () => {
  const header = (showdown: boolean) =>
    addonHeader({
      pageOrigin: 'http://192.0.2.10:5184',
      practiceOrigin: 'http://192.0.2.10:5185',
      showdown,
      builtAt: 1_800_000_000_000,
    })
  const lines = (text: string, tag: string) =>
    text
      .split('\n')
      .filter((line) => line.startsWith(`// @${tag} `) || line === `// @${tag}`)
      .map((line) => line.slice(`// @${tag}`.length).trim())

  it('names the two addresses it serves and asks for nothing else', () => {
    const text = header(false)
    expect(text.split('\n')[0]).toBe('// ==UserScript==')
    expect(text.trimEnd().split('\n').at(-1)).toBe('// ==/UserScript==')
    expect(lines(text, 'match')).toEqual([
      'http://192.0.2.10:5184/live/*',
      'http://192.0.2.10:5185/*',
    ])
    expect(lines(text, 'grant')).toEqual(GRANTS)
    expect(lines(text, 'namespace')).toEqual(['ingame-replay-viewer'])
    expect(lines(text, 'version')).toEqual(['1.1800000000'])
    expect(lines(text, 'run-at')).toEqual(['document-start'])
    expect(lines(text, 'inject-into')).toEqual(['page'])
    expect(lines(text, 'noframes')).toEqual([''])
    expect(text).not.toMatch(/@connect|@require|@downloadURL|@updateURL|GM_xmlhttpRequest/)
    expect(lines(header(true), 'match')).toEqual([
      'http://192.0.2.10:5184/live/*',
      'http://192.0.2.10:5185/*',
      SHOWDOWN_CLIENT,
    ])
    expect(SHOWDOWN_CLIENT).toMatch(/^https:\/\/[a-z.]+\/\*$/)
  })

  it('takes only an origin of a plain host', () => {
    expect(() => addonHeader({ pageOrigin: 'http://a b:1', showdown: false, builtAt: 0 })).toThrow(
      /origin/,
    )
    expect(() =>
      addonHeader({
        pageOrigin: 'http://x:1\n// @grant GM_xmlhttpRequest',
        showdown: false,
        builtAt: 0,
      }),
    ).toThrow(/origin/)
    expect(() => addonHeader({ pageOrigin: 'file://x', showdown: false, builtAt: 0 })).toThrow(
      /origin/,
    )
    expect(
      lines(
        addonHeader({ pageOrigin: 'https://viewer:443', showdown: false, builtAt: 0 }),
        'match',
      ),
    ).toEqual(['https://viewer:443/live/*'])
  })

  it('lists the viewer’s pages beside the page origin', () => {
    const options = { pageOrigin: 'http://192.0.2.10:5184', showdown: false, builtAt: 0 }
    expect(
      lines(addonHeader({ ...options, viewerOrigin: 'http://192.0.2.10:5173' }), 'match'),
    ).toEqual(['http://192.0.2.10:5184/live/*', 'http://192.0.2.10:5173/live/*'])
    for (const viewerOrigin of ['http://192.0.2.10:5173/x', 'file://x', 'x']) {
      expect(() => addonHeader({ ...options, viewerOrigin })).toThrow(/origin/)
    }
  })

  it('lists Showdown’s client on the build machine after the stand-in when it serves one', () => {
    const options = {
      pageOrigin: 'http://192.0.2.10:5184',
      practiceOrigin: 'http://192.0.2.10:5185',
      showdown: true,
      builtAt: 0,
    }
    expect(
      lines(addonHeader({ ...options, clientOrigin: 'http://192.0.2.10:5189' }), 'match'),
    ).toEqual([
      'http://192.0.2.10:5184/live/*',
      'http://192.0.2.10:5185/*',
      'http://192.0.2.10:5189/*',
      SHOWDOWN_CLIENT,
    ])
    for (const clientOrigin of ['http://192.0.2.10:5189/x', 'http://user@192.0.2.10:5189', 'x']) {
      expect(() => addonHeader({ ...options, clientOrigin })).toThrow(/origin/)
    }
  })

  it('keeps the header of a page server without the client byte for byte', () => {
    expect(header(true)).toBe(
      [
        '// ==UserScript==',
        '// @name        Ingame Replay Viewer: live play',
        '// @namespace   ingame-replay-viewer',
        '// @version     1.1800000000',
        '// @description Carries your Showdown battle to the viewer and your picks back to Showdown.',
        '// @match       http://192.0.2.10:5184/live/*',
        '// @match       http://192.0.2.10:5185/*',
        `// @match       ${SHOWDOWN_CLIENT}`,
        ...GRANTS.map((grant) => `// @grant       ${grant}`),
        '// @run-at      document-start',
        '// @inject-into page',
        '// @noframes',
        '// ==/UserScript==',
        '',
      ].join('\n'),
    )
  })

  it('takes a plain host and port only', () => {
    for (const host of [
      '192.0.2.10:5184',
      '192.0.2.10',
      'viewer',
      'viewer.example:80',
      'a-b.c:1',
    ]) {
      expect(plainHost(host)).toBe(host)
    }
    for (const host of [
      'a/b',
      'a b',
      '[::1]:80',
      'x:99999',
      'x:0',
      'x:',
      'user@x',
      '',
      undefined,
    ]) {
      expect(plainHost(host)).toBeUndefined()
    }
    expect(plainHost('300.1.1.1:80')).toBeUndefined()
    expect(plainHost('-x:80')).toBeUndefined()
  })
})
