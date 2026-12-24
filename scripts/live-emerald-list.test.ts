// The "Not shown in the game" list on every page: its elements on Emerald's live page (#231),
// the ids src/web/not-shown-view.ts writes into, under the keys, and one sheet for its rules on the
// viewer's pages, Emerald's live page and Black 2's page (#242). Read from the files, since the
// specs' Vite leaves a sheet empty.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { REPO_DIR } from './rom-paths.ts'

const web = (file: string): string => readFileSync(join(REPO_DIR, 'src', 'web', file), 'utf8')

const PAGE = web('live/emerald/index.html')
const rules = (css: string): string[] =>
  [...css.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)].map(
    ([, selector = '', body = '']) =>
      `${selector.trim().replace(/\s+/g, ' ')} {${body.replace(/\s+/g, ' ')}}`,
  )

const style = (page: string): string => /<style>([^]*?)<\/style>/.exec(web(page))?.[1] ?? ''

describe('the list on the Emerald live page', () => {
  it('stands under the keys, with the closed part under its rows', () => {
    expect(PAGE).toMatch(
      /id="keys"[^]*<h2 id="not-shown">Not shown in the game \(0\)<\/h2>\s*<ul id="not-shown-counts"><\/ul>\s*<ul id="not-shown-rows"><\/ul>\s*<details id="not-shown-apart" hidden>\s*<summary id="not-shown-apart-summary"><\/summary>\s*<ul id="not-shown-apart-counts"><\/ul>\s*<ul id="not-shown-apart-rows"><\/ul>\s*<\/details>/,
    )
    expect(PAGE).toContain('<link rel="stylesheet" href="/not-shown.css" />')
  })
})

describe('the sheet of the list', () => {
  it('keeps the first field of a row on one line, the closed part too', () => {
    const shared = rules(web('not-shown.css'))
    expect(shared).toContain(
      '#not-shown-apart-rows li, #not-shown-rows li { overflow-wrap: anywhere; }',
    )
    expect(shared).toContain(
      '#not-shown-apart-rows .log-kind, #not-shown-rows .log-kind { white-space: nowrap; }',
    )
  })

  // Tester finding 4 (W7-59): with bullets on both lists, "the battle's format and settings (3)"
  // read as the first row. The counts drop their bullets and keep a gap before the rows.
  it('sets the counts apart from the rows: no bullets, and a gap before the rows', () => {
    const shared = rules(web('not-shown.css'))
    for (const id of ['#not-shown-counts', '#not-shown-apart-counts']) {
      const rule = shared.find((each) => each.startsWith(`${id} {`)) ?? ''
      expect(rule, id).toContain('list-style: none;')
      expect(rule, id).toMatch(/margin-bottom: [\d.]+em;/)
    }
    expect(web('not-shown.css')).not.toMatch(/#not-shown-rows \{[^}]*list-style/)
  })

  it('is what each page takes', () => {
    for (const page of ['index.html', 'emulator.html']) {
      expect(web(page), page).toContain('<link rel="stylesheet" href="./not-shown.css" />')
    }
    expect(PAGE).toContain('<link rel="stylesheet" href="/not-shown.css" />')
    // Black 2's page has a Vite root of its own, where a link out of it does not resolve.
    expect(web('gen5/not-shown-view.ts')).toContain("import '../not-shown.css'")
  })

  it('has no second copy in a page', () => {
    const pages = ['index.html', 'emulator.html', 'live/emerald/index.html', 'gen5/index.html']
    for (const page of pages) {
      expect(
        rules(style(page)).filter((rule) => rule.includes('#not-shown')),
        page,
      ).toEqual([])
    }
  })
})
