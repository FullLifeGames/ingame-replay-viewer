import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { runInNewContext } from 'node:vm'

import { afterEach, describe, expect, it } from 'vitest'

import { applyEdits, EDITS, editClient, literalText, replaceSites } from './live-client-edits.ts'
import type { EditRule } from './live-client-edits.ts'

const PLAY = 'play.pokemonshowdown.com'
const LINK = ' | <a href="/licences.html" target="_blank">Licences and source</a>'

/** The invented site of each rule whose site looks the same in every file. */
const PLAIN_SITES: Readonly<Record<string, [string, string]>> = {
  E1: [
    'a(`https://${Config.routes.client}/x`);',
    'a(`${location.protocol}//${Config.routes.client}/x`);',
  ],
  E1b: [
    "a('https://' + Config.routes.client);",
    "a(location.protocol + '//' + Config.routes.client);",
  ],
  E7: [
    'if (!res) {\n\tPS.user.initializing = false;\n\treturn;\n}',
    'if (!res) {\n\tPS.user.initializing = false; PS.user.update(null);\n\treturn;\n}',
  ],
}

/** An invented site of each rule in each of its files, and what the rule makes of it. */
function siteOf(rule: string, file: string, site = 0): [string, string] {
  const plain = PLAIN_SITES[rule]
  if (plain !== undefined) return plain
  switch (rule) {
    case 'E2':
      return file.endsWith('.js')
        ? [
            "s(location.protocol + '//' + location.hostname === Storage.origin);",
            "s(location.protocol + '//' + location.host === Storage.origin);",
          ]
        : [
            's(`${location.protocol}//${location.hostname}` === PSStorage.origin);',
            's(`${location.protocol}//${location.host}` === PSStorage.origin);',
          ]
    case 'E6':
      return file.endsWith('.tsx')
        ? ['<small><a>{TL`Privacy`}</a></small>', `<small><a>{TL\`Privacy\`}</a>${LINK}</small>`]
        : ['<small>Privacy</a></small>', `<small>Privacy</a>${LINK}</small>`]
    default:
      if (file.endsWith('.css'))
        return [
          'b { background: url(https://play.pokemonshowdown.com/fx/x.png) }',
          'b { background: url(/fx/x.png) }',
        ]
      return site % 2 === 0
        ? ['<img src="//play.pokemonshowdown.com/x.png" />', '<img src="/x.png" />']
        : ['<a href="https://play.pokemonshowdown.com/y">', '<a href="/y">']
  }
}

/** Invented files that hold each rule's sites as often as the table counts them, between lines of
 * their own, and the same files as the rules should leave them. */
function invented(rules: readonly EditRule[] = EDITS) {
  const before = new Map<string, string>()
  const after = new Map<string, string>()
  const add = (map: Map<string, string>, file: string, line: string) => {
    map.set(file, `${map.get(file) ?? '// invented line\n'}${line}\n// invented line\n`)
  }
  for (const rule of rules) {
    for (const [file, count] of Object.entries(rule.files)) {
      for (let site = 0; site < count; site += 1) {
        const [from, to] = siteOf(rule.id, file, site)
        add(before, file, from)
        add(after, file, to)
      }
    }
  }
  return { before, after }
}

describe('the edit list', () => {
  it('runs E1 to E7 in order, each on files of the client', () => {
    expect(EDITS.map(({ id }) => id)).toEqual(['E1', 'E1b', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7'])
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
