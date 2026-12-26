import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { runInNewContext } from 'node:vm'

import { afterEach, describe, expect, it } from 'vitest'

import { applyEdits, EDITS, editClient, literalText, replaceSites } from './live-client-edits.ts'
import { invented, LINK, PLAY, siteOf } from './live-client-edits-sample.ts'

describe('the edit list', () => {
  it('runs E1 to E11 in order, each on files of the client', () => {
    expect(EDITS.map(({ id }) => id)).toEqual([
      'E1',
      'E1b',
      'E2',
      'E3',
      'E4',
      'E5',
      'E6',
      'E7',
      'E8',
      'E8b',
      'E9',
      'E10',
      'E11',
    ])
    for (const rule of EDITS) {
      expect(Object.keys(rule.files).length).toBeGreaterThan(0)
      for (const [file, count] of Object.entries(rule.files)) {
        expect(file.startsWith(`${PLAY}/`)).toBe(true)
        expect(count).toBeGreaterThan(0)
      }
    }
  })

  it('replaces each counted site', () => {
    const { before, after } = invented()
    expect(applyEdits(before)).toEqual(after)
  })

  it('reads the text a pattern finds when it finds one string as it is', () => {
    expect(literalText(/a\.b\/\(c\)/g)).toBe('a.b/(c)')
    expect(literalText(new RegExp('https://x', 'g'))).toBe('https://x')
    for (const pattern of [/a.b/g, /(?:a)?b/g, /\/\//gi, /a\.b/]) {
      expect(literalText(pattern)).toBeUndefined()
    }
  })

  it('makes the origin checks hold on a port over plain HTTP', () => {
    const location = { protocol: 'http:', host: '192.0.2.10:5189', hostname: '192.0.2.10' }
    const Config = { routes: { client: location.host } }
    const checks: [string, string][] = [
      [
        "Storage.origin = 'https://' + Config.routes.client;",
        "location.protocol + '//' + location.hostname === Storage.origin",
      ],
      [
        'PSStorage.origin = `https://${Config.routes.client}`;',
        '`${location.protocol}//${location.hostname}` === PSStorage.origin',
      ],
    ]
    for (const [origin, check] of checks) {
      const text = `${origin}\nsame = ${check};\n`
      const run = (code: string) =>
        runInNewContext(`var Storage = {}, PSStorage = {}, same;\n${code}\nsame`, {
          location,
          Config,
        }) as boolean
      expect(run(text)).toBe(false)
      const rules = EDITS.filter(({ id }) => id.startsWith('E1') || id === 'E2')
      expect(run(rules.reduce((edited, rule) => replaceSites(rule, edited).text, text))).toBe(true)
    }
  })

  it("lets the new client's top bar offer a name once the login knows nobody", () => {
    const upkeep = [
      'PSLoginServer.query(',
      "\t'upkeep', { challstr }",
      ').then(res => {',
      '\tif (!res?.username) {',
      '\t\tPS.user.initializing = false;',
      '\t\treturn;',
      '\t}',
      '\tPS.user.initializing = false;',
      '});',
    ].join('\n')
    const run = (code: string) =>
      runInNewContext(
        `var updated = 0, challstr = '4|c';
        var PS = { user: { initializing: true, update: function () { updated += 1 } } };
        var PSLoginServer = { query: function () { return { then: function (next) { next({ username: '' }) } } } };
        ${code}
        [PS.user.initializing, updated]`,
      ) as [boolean, number]
    expect(run(upkeep)).toEqual([false, 0])
    const rule = EDITS.find(({ id }) => id === 'E7')
    expect(rule).toBeDefined()
    if (rule === undefined) return
    expect(replaceSites(rule, upkeep).sites).toBe(1)
    expect(run(replaceSites(rule, upkeep).text)).toEqual([false, 1])
  })

  it('has both clients post the typed name with their getassertion', () => {
    const oldClient = `$.post(url, {\n\tact: 'getassertion',\n\tuserid: userid,\n\tchallstr: c\n});`
    const newClient =
      "PSLoginServer.rawQuery(\n\t'getassertion', { userid, challstr: this.challstr }\n)"
    const [e8, e8b] = ['E8', 'E8b'].map((id) => EDITS.find((rule) => rule.id === id))
    expect(e8?.files).toEqual({ [`${PLAY}/src/oldclient/client.js`]: 1 })
    expect(e8b?.files).toEqual({ [`${PLAY}/src/client-main.ts`]: 1 })
    if (e8 === undefined || e8b === undefined) return
    expect(replaceSites(e8, oldClient).text).toContain("act: 'getassertion', name: name,")
    expect(replaceSites(e8b, newClient).text).toContain(
      "'getassertion', { userid, name, challstr: this.challstr }",
    )
  })

  // The new client dials from a worker, which left the port off an https address (#248).
  it("has the new client's worker dial the server's port over https too", () => {
    const worker = [
      "const port = serverInfo.protocol === 'https' ? '' : `:${serverInfo.port}`;",
      'const url = `${serverInfo.protocol}://${serverInfo.host}${port}/showdown`;',
    ].join('\n')
    const e9 = EDITS.find(({ id }) => id === 'E9')
    expect(e9?.files).toEqual({ [`${PLAY}/src/client-connection-worker.ts`]: 1 })
    if (e9 === undefined) return
    const dialled = (protocol: string, port: number) =>
      runInNewContext(
        `var serverInfo = ${JSON.stringify({ protocol, port, host: 'name.example' })};
        ${replaceSites(e9, worker).text}
        url`,
      ) as string
    expect(dialled('https', 8450)).toBe('https://name.example:8450/showdown')
    expect(dialled('http', 5189)).toBe('http://name.example:5189/showdown')
  })

  // The fallback of the new client, without its worker, read a port set under https alone (#260).
  it("has the new client's fallback dial the server's port over http too", () => {
    const fallback = [
      "const port = server.protocol === 'https' ? `:${server.port}` : `:${server.httpport!}`;",
      'const url = `${server.protocol}://${server.host}${port}/showdown`;',
    ].join('\n')
    const e10 = EDITS.find(({ id }) => id === 'E10')
    expect(e10?.files).toEqual({ [`${PLAY}/src/client-connection.ts`]: 1 })
    if (e10 === undefined) return
    const dialled = (code: string, server: object) =>
      runInNewContext(
        `var server = ${JSON.stringify({ host: 'name.example', ...server })};
        ${code.replace('!', '')}
        url`,
      ) as string
    const plain = { protocol: 'http', port: 5189 }
    expect(dialled(fallback, plain)).toBe('http://name.example:undefined/showdown')
    const edited = replaceSites(e10, fallback).text
    expect(dialled(edited, plain)).toBe('http://name.example:5189/showdown')
    expect(dialled(edited, { protocol: 'https', port: 8450, httpport: 8450 })).toBe(
      'https://name.example:8450/showdown',
    )
  })

  // The old client skips SockJS for `localhost` and dialled without TLS from an https page (#260).
  it("has the old client's socket to localhost take the page's scheme", () => {
    const socket = "var url = 'ws://' + Config.server.host + ':' + port + '/websocket';"
    const e11 = EDITS.find(({ id }) => id === 'E11')
    expect(e11?.files).toEqual({ [`${PLAY}/src/oldclient/client.js`]: 1 })
    if (e11 === undefined) return
    const dialled = (protocol: string) =>
      runInNewContext(
        `var location = ${JSON.stringify({ protocol })}, port = 8450;
        var Config = { server: { host: 'localhost' } };
        ${replaceSites(e11, socket).text}
        url`,
      ) as string
    expect(dialled('https:')).toBe('wss://localhost:8450/websocket')
    expect(dialled('http:')).toBe('ws://localhost:8450/websocket')
  })

  it('throws naming the rule and the file on a count off by one', () => {
    const { before } = invented()
    const file = `${PLAY}/src/battle-animations-moves.ts`
    const count = EDITS[0]?.files[file] ?? 0
    before.set(file, `${before.get(file) ?? ''}${siteOf('E1', file)[0]}\n`)
    expect(() => applyEdits(before)).toThrow(
      `live-client: E1 found ${String(count + 1)} in ${file}, not ${String(count)}`,
    )
    const fewer = invented().before
    const css = `${PLAY}/style/sim-types.css`
    const counted = EDITS.find(({ id }) => id === 'E4')?.files[css] ?? 0
    fewer.set(css, (fewer.get(css) ?? '').replace('https://play.pokemonshowdown.com/', ''))
    expect(() => applyEdits(fewer)).toThrow(
      `live-client: E4 found ${String(counted - 1)} in ${css}, not ${String(counted)}`,
    )
  })

  it('throws naming a file the client lacks', () => {
    const { before } = invented()
    before.delete(`${PLAY}/index-new.html`)
    expect(() => applyEdits(before)).toThrow(`live-client: E5 has no file ${PLAY}/index-new.html`)
  })

  it("adds the link to the old page's footer, the new page's and the new client's", () => {
    expect(EDITS.find(({ id }) => id === 'E6')?.files).toEqual({
      [`${PLAY}/index-old.html`]: 1,
      [`${PLAY}/index-new.html`]: 1,
      [`${PLAY}/src/panel-mainmenu.tsx`]: 1,
    })
  })

  it('adds the licences link once, and a second run throws', () => {
    const edited = applyEdits(invented().before)
    const footer = EDITS.find(({ id }) => id === 'E6')
    for (const file of Object.keys(footer?.files ?? {})) {
      expect(edited.get(file)?.split(LINK)).toHaveLength(2)
      if (footer) expect(replaceSites(footer, edited.get(file) ?? '').sites).toBe(0)
    }
    expect(() => applyEdits(edited)).toThrow(/^live-client: E1 found 0 in /)
  })
})

describe('the edits on the checkout', () => {
  let root = ''
  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('writes every file once all rules hold, and none when one fails', () => {
    root = mkdtempSync(join(tmpdir(), 'live-client-edits-'))
    const { before, after } = invented()
    for (const [file, text] of before) {
      mkdirSync(dirname(join(root, file)), { recursive: true })
      writeFileSync(join(root, file), text)
    }
    const last = `${PLAY}/src/panel-mainmenu.tsx`
    writeFileSync(join(root, last), '// no footer\n')
    expect(() => {
      editClient(root)
    }).toThrow(`live-client: E6 found 0 in ${last}, not 1`)
    const first = `${PLAY}/src/client-main.ts`
    expect(readFileSync(join(root, first), 'utf8')).toBe(before.get(first))
    writeFileSync(join(root, last), before.get(last) ?? '')
    editClient(root)
    for (const [file, text] of after) expect(readFileSync(join(root, file), 'utf8')).toBe(text)
  })
})
