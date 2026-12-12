import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { archiveHref } from './gen5-files.ts'
import { archiveName, VIEWER_REPOSITORY } from './gen5-manifest.ts'
import { CLIENT_SOURCE, SERVER_SOURCE } from './live-client.ts'
import { EDITS, PLAY } from './live-client-edits.ts'
import { buildRecord, RECORD_FILE } from './live-client-record.ts'
import { clientLicencesHtml } from './live-client-licences.ts'
import {
  CLIENT_ARCHIVES,
  leadingComment,
  loadedFiles,
  readClientLicences,
} from './live-client-licences-read.ts'

const folder = mkdtempSync(join(tmpdir(), 'live-client-licences-'))
afterAll(() => {
  rmSync(folder, { recursive: true, force: true })
})

/** Writes `text` to `path` inside the fixture folder, with its folders. */
function put(path: string, text: string | Uint8Array): void {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), text)
}

const SITE = `client/${PLAY}`
const PLANTED = '<script>alert(1)</script>'
put('client/LICENSE', 'GNU AFFERO GENERAL PUBLIC LICENSE\nVersion 3 & more')
put('server/LICENSE', 'The MIT License (MIT)\nCopyright <someone>')
put(`sources/${archiveName(CLIENT_SOURCE)}`, 'x'.repeat(1234))
put(`sources/${archiveName(SERVER_SOURCE)}`, 'y'.repeat(56789))
put(
  `${SITE}/caches/index-old.html`,
  [
    '<link rel="stylesheet" href="/style/battle.css?5b18" />',
    '<link rel="stylesheet" href="/style/icons.css?932f" />',
    '<script nomodule src="/js/lib/noted.js"></script>',
    '<script src="/js/lib/bare.min.js?803e"></script>',
    '<script src="/js/client.js"></script>',
  ].join('\n'),
)
put(
  `${SITE}/caches/index-new.html`,
  [
    '<script src="/js/lib/lines.js"></script>',
    '<script>linkStyle("/style/icons.css");</script>',
    '<script src="/js/lib/noted.js"></script>',
  ].join('\n'),
)
put(`${SITE}/js/lib/noted.js`, `/*! Noted 1.0 ${PLANTED} */\nvar a = 1 /* not this */`)
put(`${SITE}/js/lib/bare.min.js`, '!function(){var b=2}()\n/* late */')
put(`${SITE}/js/lib/lines.js`, '\uFEFF//     Lines 1.3\n\n//     (c) Someone\n\n(function(){})')
put(`${SITE}/js/lib/unloaded.js`, '/* Unloaded */')
put(`${SITE}/style/battle.css`, '/* the client */\n.a { color: red }')
put(
  `${SITE}/style/icons.css`,
  "/*!\n *  Icons 4.7.0\n */\n@font-face { src: url('fonts/icons.eot?v=4'); src: url('fonts/icons.eot?#iefix') }\n.b { background: url(fonts/icons.woff2) }",
)
put(`${SITE}/style/fonts/icons.eot`, new Uint8Array([0, 1, 2, 3]))
put(`${SITE}/style/fonts/icons.woff2`, 'wOF2\u0000')
put(`${SITE}/style/fonts/unused.ttf`, 'TTF')

const COMMIT = 'c0ffee'.padEnd(40, '0')
const BUILD = 'b01d'.padEnd(40, '0')
/** The record of a build whose list lacked the last rule of today's table. */
const RECORDED = EDITS.slice(0, -1)
put(`client/${RECORD_FILE}`, JSON.stringify(buildRecord(RECORDED, { commit: BUILD })))
const clean = (...args: string[]) => (args[0] === 'status' ? '' : `${COMMIT}\n`)
const paths = {
  checkout: join(folder, 'client'),
  serverCheckout: join(folder, 'server'),
  sources: join(folder, 'sources'),
}

describe('the leading comment', () => {
  it('quotes a block comment or a run of line comments at the start, and nothing else', () => {
    expect(leadingComment('\n /*! A */ var a /* B */')).toBe('/*! A */')
    expect(leadingComment('\uFEFF// A\n//\n\n// B\nvar b // C')).toBe('// A\n//\n\n// B')
    expect(leadingComment('var c /* C */')).toBeUndefined()
    expect(leadingComment('/* never closed')).toBeUndefined()
    expect(leadingComment('wOF2\u0000')).toBeUndefined()
  })
})

describe('the files of js/lib/ and style/fonts/ the pages load', () => {
  it('lists each once with what loads it and its notice, the fonts with their style sheet', () => {
    expect(loadedFiles(join(folder, SITE))).toEqual([
      { path: 'js/lib/bare.min.js', by: ['caches/index-old.html'], notice: undefined },
      {
        path: 'js/lib/lines.js',
        by: ['caches/index-new.html'],
        notice: '//     Lines 1.3\n\n//     (c) Someone',
      },
      {
        path: 'js/lib/noted.js',
        by: ['caches/index-old.html', 'caches/index-new.html'],
        notice: `/*! Noted 1.0 ${PLANTED} */`,
      },
      { path: 'style/fonts/icons.eot', by: ['style/icons.css'], notice: undefined },
      { path: 'style/fonts/icons.woff2', by: ['style/icons.css'], notice: undefined },
      {
        path: 'style/icons.css',
        by: ['caches/index-old.html', 'caches/index-new.html'],
        notice: '/*!\n *  Icons 4.7.0\n */',
      },
    ])
  })

  it('stops on a loaded file that is not there', () => {
    const site = join(folder, 'broken', PLAY)
    mkdirSync(join(site, 'caches'), { recursive: true })
    writeFileSync(join(site, 'caches', 'index-old.html'), '<script src="/js/lib/gone.js"></script>')
    writeFileSync(join(site, 'caches', 'index-new.html'), '')
    expect(() => loadedFiles(site)).toThrow(/js\/lib\/gone\.js.*caches\/index-old\.html/)
  })
})

describe('the licences page', () => {
  const html = clientLicencesHtml(readClientLicences(paths, clean))

  it('names both licences and the commit of the viewer with a link to it', () => {
    expect(html).toContain('AGPL-3.0')
    expect(html).toContain('MIT')
    expect(html).toContain(`${VIEWER_REPOSITORY}/tree/${COMMIT}`)
  })

  it('lists each edit rule with its words, files and counts from the table', () => {
    const last = EDITS.at(-1)
    expect(html).not.toContain(`id="edit-${last?.id ?? ''}"`)
    for (const rule of RECORDED) {
      expect(html).toContain(`id="edit-${rule.id}"`)
      const item = html.slice(html.indexOf(`id="edit-${rule.id}"`)).split('</ul>')[0]
      expect(item).toContain(rule.words.replaceAll("'", '&#39;'))
      for (const [file, count] of Object.entries(rule.files)) {
        expect(item).toMatch(new RegExp(`<code>${file}</code>: ${String(count)} place`))
      }
    }
  })

  it('shows what a rule finds as its text when plain, else as its pattern, both escaped', () => {
    const itemOf = (page: string, id: string) =>
      page.slice(page.indexOf(`id="edit-${id}"`)).split('<ul>')[0]
    const client = ['https://$', '{Config.routes.client}'].join('')
    expect(itemOf(html, 'E1')).toContain(`finds the text <code>${client}</code>`)
    expect(itemOf(html, 'E1b')).toContain(
      'finds the text <code>&#39;https://&#39; + Config.routes.client</code>',
    )
    expect(itemOf(html, 'E3')).toContain(
      'finds the pattern <code>(?:https:)?\\/\\/play\\.pokemonshowdown\\.com\\/</code>',
    )
    const rule = { id: 'X', words: 'Invented', files: { a: 1 }, put: '<i>' }
    const input = readClientLicences(paths, clean)
    const plain = clientLicencesHtml({ ...input, edits: [{ ...rule, find: /<b> & \./g }] })
    expect(itemOf(plain, 'X')).toContain('finds the text <code>&lt;b&gt; &amp; .</code>')
    const pattern = clientLicencesHtml({ ...input, edits: [{ ...rule, find: /<b>+/g }] })
    expect(itemOf(pattern, 'X')).toContain('finds the pattern <code>&lt;b&gt;+</code>')
    expect(itemOf(pattern, 'X')).toContain('puts <code>&lt;i&gt;</code>')
  })

  it('offers both archives with commit, basis, tar hash, size and upstream link', () => {
    expect(CLIENT_ARCHIVES).toEqual([CLIENT_SOURCE, SERVER_SOURCE])
    for (const [source, size] of [
      [CLIENT_SOURCE, '1,234'],
      [SERVER_SOURCE, '56,789'],
    ] as const) {
      expect(html).toContain(`href="${archiveHref(source)}"`)
      for (const text of [source.commit, source.tar, `${size} bytes`]) expect(html).toContain(text)
      expect(html).toContain(`${source.repository}/tree/${source.commit}`)
    }
  })

  it('quotes each loaded file notice escaped, or says it carries none', () => {
    expect(html).toContain('/*! Noted 1.0 &lt;script&gt;alert(1)&lt;/script&gt; */')
    expect(html).not.toContain(PLANTED)
    expect(html).toContain('Icons 4.7.0')
    const bare = html.slice(html.indexOf('js/lib/bare.min.js')).split('<h3')[0]
    expect(bare).toContain('It carries no leading comment.')
    expect(html).not.toContain('unloaded.js')
    expect(html).not.toContain('unused.ttf')
  })

  it('holds both licence texts escaped', () => {
    expect(html).toContain('GNU AFFERO GENERAL PUBLIC LICENSE\nVersion 3 &amp; more')
    expect(html).toContain('The MIT License (MIT)\nCopyright &lt;someone&gt;')
  })

  it("names the build's commit beside the server's, from the record", () => {
    expect(html).toContain(`The build applied the rules below at commit ${BUILD}`)
    expect(html).toContain(`${VIEWER_REPOSITORY}/tree/${BUILD}`)
    const unknown = { ...readClientLicences(paths, clean), build: { unknown: 'changes' as const } }
    expect(clientLicencesHtml(unknown)).toContain('The build ran from a tree with changes')
    const noGit = { ...readClientLicences(paths, clean), build: { unknown: 'no git' as const } }
    expect(clientLicencesHtml(noGit)).toContain(
      "The build could not read the viewer's commit with git, so this page names no commit for it.",
    )
  })

  it('names no commit and says why for a tree with changes or without git', () => {
    const changed = readClientLicences(paths, (...args) => (args[0] === 'status' ? ' M x' : ''))
    const page = clientLicencesHtml({ ...changed, build: { unknown: 'no git' } })
    expect(page).not.toContain(`${VIEWER_REPOSITORY}/tree/`)
    expect(page).toContain('changes that no commit holds')
    const none = clientLicencesHtml({ ...changed, viewer: { unknown: 'no git' } })
    expect(none).toContain('could not read')
  })
})
