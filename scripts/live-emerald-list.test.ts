// The elements and the style of "Not shown in the game" on Emerald's live page (#231): the ids
// src/web/not-shown-view.ts writes into, under the keys, and a style sheet of its own whose rules
// the viewer's page holds too. Read from the files, since the specs' Vite leaves a sheet empty.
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

describe('the list on the Emerald live page', () => {
  it('stands under the keys, with the closed part under its rows', () => {
    expect(PAGE).toMatch(
      /id="keys"[^]*<h2 id="not-shown">Not shown in the game \(0\)<\/h2>\s*<ul id="not-shown-counts"><\/ul>\s*<ul id="not-shown-rows"><\/ul>\s*<details id="not-shown-apart" hidden>\s*<summary id="not-shown-apart-summary"><\/summary>\s*<ul id="not-shown-apart-counts"><\/ul>\s*<ul id="not-shown-apart-rows"><\/ul>\s*<\/details>/,
    )
    expect(PAGE).toContain('<link rel="stylesheet" href="/not-shown.css" />')
  })

  it("looks as on the viewer's page", () => {
    const shared = rules(web('not-shown.css'))
    expect(shared.length).toBeGreaterThan(0)
    const viewer = /<style>([^]*?)<\/style>/.exec(web('index.html'))?.[1] ?? ''
    expect(rules(viewer)).toEqual(expect.arrayContaining(shared))
  })
})
