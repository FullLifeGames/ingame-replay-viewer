import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { ARCHIVES } from '../src/gen5/seven-zip.fixtures'
import { fromBase64 } from '../src/gen5/lzma.fixtures'
import { type CoreStamp, placeOwnCore, readOwnCore, stampIn } from './gen5-own-core'

const STAMP: CoreStamp = {
  build: 'wait',
  flags: ['-sONE=1'],
  commit: 'a'.repeat(40),
  date: '2026-12-28',
  dirty: false,
}
const stamped = (text: string) => [{ name: 'viewer.json', bytes: new TextEncoder().encode(text) }]

const root = mkdtempSync(join(tmpdir(), 'gen5-own-core-'))
afterAll(() => {
  rmSync(root, { recursive: true, force: true })
})

// Scene (#266): the licences page says when, from which commit and with which flags we built the
// core it sends, and reads it from the core's own archive.
describe('stampIn', () => {
  it("reads the build's stamp from the archive's files", () => {
    expect(stampIn(stamped(JSON.stringify(STAMP)))).toEqual(STAMP)
  })

  it('names the script for an archive without a stamp, or with half of one', () => {
    for (const files of [[], stamped('{"build":"wait"}'), stamped('no JSON')])
      expect(() => stampIn(files)).toThrow('run node scripts/gen5-core-build.ts')
  })
})

describe('readOwnCore', () => {
  it('finds none where nobody built the core', () => {
    expect(readOwnCore(join(root, 'none.data'))).toBeUndefined()
  })

  it('refuses an archive that no stamp describes', () => {
    const file = join(root, 'bare.data')
    writeFileSync(file, fromBase64(ARCHIVES.encodedHeader))
    expect(() => readOwnCore(file)).toThrow('run node scripts/gen5-core-build.ts')
  })
})

// Scene: the core is built anew while the built page's server runs. The page's folder keeps the
// core its licences page describes.
describe('placeOwnCore', () => {
  it('copies the core to its path in the built page, and nothing where there is none', () => {
    const core = join(root, 'core.data')
    copyFileSync(import.meta.filename, core)
    placeOwnCore(join(root, 'page'), core)
    const placed = join(root, 'page', 'gen5-core', 'melonds-wasm.data')
    expect(readFileSync(placed)).toEqual(readFileSync(core))
    expect(() => {
      placeOwnCore(join(root, 'empty'), join(root, 'none.data'))
    }).not.toThrow()
  })
})
