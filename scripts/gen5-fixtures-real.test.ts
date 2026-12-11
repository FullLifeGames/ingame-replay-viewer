// The invented fixtures of the Gen 5 specs (#97) against pokebw2's real numbers in
// build/gen5/bw2.json, which scripts/gen5-bw2.ts generates from the pinned checkout. A fixture
// carries pokebw2's names with numbers made up for the specs: no field may sit at the generated
// place and no other number may equal the generated one under the same name, else the tracked
// fixture would hold pokebw2's layout. The rules live in scripts/gen5-numbers-compare.ts, which
// the typed-literal check shares; a value from 0 to 3 counts like a large one, and that header
// says why. scripts/gen5-fixtures-compared.ts lists the fixtures compared. CI fetches the pin and
// generates the file before the check, so there a missing file fails the guard; on a machine
// without it the spec skips. CI's log is public, so a failure lists names alone.
//
// A constant, a define or a table cell that no reader outputs escapes that compare, so each fixture
// module's C is also read by name against pokebw2's listed C files (#195): no value of its own may
// equal the real one under the same name. scripts/gen5-bw2-c-names.ts says what counts.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { byNameHits, cNames, type CNames, sourceTexts } from './gen5-bw2-c-names.ts'
import { listedReader, POKEBW2_FILES } from './gen5-bw2-source.ts'
import { at, namesAt } from './gen5-numbers-compare.ts'
import { COMPARED } from './gen5-fixtures-compared.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const FILE = GEN5_PATHS.bw2Json

/** The folders whose `*.fixtures.ts` modules the guard walks. */
const FOLDERS = ['src/gen5/', 'src/gen5/backend/', 'scripts/']

/** The fixture modules that hold no number of pokebw2: the hand lists' C of names alone and the
 * archives' fixtures. `ROUTINE` beside `ENTRY` stays out of the compare too: it is the build of our
 * own routine, not pokebw2's. */
const NOT_POKEBW2 = [
  'scripts/gen5-hand-lists.fixtures.ts',
  'src/gen5/lzma.fixtures.ts',
  'src/gen5/seven-zip.fixtures.ts',
]

/** Every fixture module of the folders, by its path in the repository. */
const MODULES = FOLDERS.flatMap((folder) =>
  readdirSync(new URL(`../${folder}`, import.meta.url))
    .filter((file) => file.endsWith('.fixtures.ts'))
    .map((file) => `${folder}${file}`),
)

/** pokebw2's listed C sources and headers, which the by-name check reads. */
const LISTED_C = POKEBW2_FILES.filter((file) => /\.[ch]$/.test(file))
const missingC = () => LISTED_C.filter((file) => !existsSync(join(GEN5_PATHS.pokebw2, file)))

// Scene: CI must never pass with the spec on the real numbers skipped.
it.runIf(Boolean(process.env.CI))('finds build/gen5/bw2.json under CI', () => {
  expect(existsSync(FILE), 'build/gen5/bw2.json exists').toBe(true)
})

// Scene: CI must never pass with the by-name check skipped.
it.runIf(Boolean(process.env.CI))("finds pokebw2's listed C files under CI", () => {
  expect(missingC()).toEqual([])
})

describe('the fixtures under the guard', () => {
  // Scene: a new fixture module with pokebw2's names must not slip past the compare below.
  it('compares every fixture module of its folders or names it as no pokebw2 fixture', () => {
    const known = new Set([...COMPARED.map(({ module }) => module), ...NOT_POKEBW2])
    expect(MODULES.filter((module) => !known.has(module))).toEqual([])
  })
})

describe.skipIf(!existsSync(FILE))('the invented fixtures on the real numbers', () => {
  let cached: Bw2Numbers | undefined
  const real = (): Bw2Numbers => (cached ??= JSON.parse(readFileSync(FILE, 'utf8')) as Bw2Numbers)

  it('finds each fixture its place in the generated file', () => {
    const missing = COMPARED.filter(({ path }) => at(real(), path) === undefined)
    expect(missing.map(({ name }) => name)).toEqual([])
  })

  for (const { module, name, value, path } of COMPARED) {
    // Scene: a fixture whose members sit in the real order with natural types gets the real
    // offsets for free; the guard names each such number so that it moves.
    it(`${module}: no number of ${name} equals the generated one`, () => {
      expect(namesAt(value, real(), path, name)).toEqual([])
    })
  }
})

describe.skipIf(missingC().length > 0)("the fixtures' C by name on pokebw2's", () => {
  let cached: CNames | undefined
  const real = (): CNames => (cached ??= cNames(LISTED_C.map(listedReader(GEN5_PATHS.pokebw2))))

  for (const module of MODULES) {
    // Scene: a fixture copies a constant or a cell of pokebw2 that no reader outputs; the guard
    // names it so that it moves.
    it(`${module}: no constant, define or table cell equals pokebw2's under its name`, () => {
      const source = readFileSync(new URL(`../${module}`, import.meta.url), 'utf8')
      expect(byNameHits(sourceTexts(source), real())).toEqual([])
    })
  }
})
