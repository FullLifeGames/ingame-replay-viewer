// The public site holds no part of the live add-on (#178): the add-on, its practice pages and the
// Emerald live page (#193) are served only by the page server with --live or the dev server, for the
// player's own devices. The site's build takes the pages that vite.config.ts names and the files
// they reach, and copies src/web/public/.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import config from '../vite.config.ts'
import { REPO_DIR } from './rom-paths.ts'

const KEPT_OUT = ['src/web/addon/', 'src/web/practice/', 'src/web/live/']

/** The relative addresses a page or a module names: script sources, imports and worker URLs. */
function namedFiles(file: string): string[] {
  const text = readFileSync(file, 'utf8')
  const pattern = file.endsWith('.html')
    ? /\bsrc="(\.{1,2}\/[^"]+)"/g
    : /(?:\bfrom|\bimport|\bnew URL\()\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g
  return [...text.matchAll(pattern)].flatMap(([, named]) => (named === undefined ? [] : [named]))
}

/** The file a relative address names, as Vite resolves a TypeScript import without its suffix. */
function resolved(from: string, named: string): string | undefined {
  const base = resolve(dirname(from), named)
  return [base, `${base}.ts`, join(base, 'index.ts')].find(
    (each) => existsSync(each) && statSync(each).isFile(),
  )
}

/** Every file the site's pages reach by relative addresses. */
function reachedFrom(inputs: readonly string[]): string[] {
  const reached = new Set<string>()
  const queue = [...inputs]
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    if (reached.has(file)) continue
    reached.add(file)
    if (!/\.(?:html|ts)$/.test(file)) continue
    for (const named of namedFiles(file)) {
      const next = resolved(file, named)
      if (next !== undefined) queue.push(next)
    }
  }
  return [...reached].map((file) => relative(REPO_DIR, file))
}

const inputs = (): string[] => {
  const input = config.build?.rolldownOptions?.input
  return typeof input === 'object' && !Array.isArray(input) ? Object.values(input) : []
}

const keptOut = (file: string): boolean => KEPT_OUT.some((folder) => file.startsWith(folder))

describe('the public site', () => {
  it('keeps the add-on out of the public site', () => {
    const pages = inputs()
    expect(pages.map((page) => relative(REPO_DIR, page))).toEqual([
      'src/web/index.html',
      'src/web/emulator.html',
    ])
    const reached = reachedFrom(pages)
    expect(reached).toContain('src/web/wasm/worker.ts')
    expect(reached).toContain('src/script/lines.ts')
    expect(reached.filter(keptOut)).toEqual([])

    const publicDir = join(REPO_DIR, 'src', 'web', 'public')
    const names = readdirSync(publicDir, { recursive: true, encoding: 'utf8' })
    expect(names.length).toBeGreaterThan(0)
    for (const name of names.filter((each) => statSync(join(publicDir, each)).isFile())) {
      expect(name).not.toMatch(/addon|practice/)
      const text = readFileSync(join(publicDir, name), 'utf8')
      expect(text).not.toMatch(/addon\.user\.js|irv-/)
    }
  })
})
