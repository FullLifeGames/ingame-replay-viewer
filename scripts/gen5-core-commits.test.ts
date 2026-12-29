// Our 7z unpacker (src/gen5/seven-zip.ts) on the four core builds of the site scripts/gen5-fetch.ts
// unpacks: each gives its five files with every CRC held, license.txt is the same in all four,
// and each wasm names the commits the manifest pins (scripts/gen5-pins.ts): melonDS's library
// version with the short form of its commit, RetroArch's short commit, the LLVM commit that names
// Emscripten's release, and zlib's version. CI fetches the two pinned packages before the check,
// so there a missing site fails the guard; on a machine without it the spec skips. Our own build of
// the core (scripts/gen5-core-build.ts, #266) goes through the same checks where the machine holds
// one, which CI does not.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { type SevenZipEntry, unpack7z } from '../src/gen5/seven-zip.ts'
import { COMPONENTS, SITE_FILES } from './gen5-manifest.ts'
import { STAMP_FILE } from './gen5-own-core.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { EMSCRIPTEN_LLVM_COMMIT, MELONDS_SOURCE, RETROARCH_SOURCE } from './gen5-pins.ts'

const CORES = SITE_FILES.map((file) => file.path).filter((path) =>
  /^data\/cores\/melonds-[a-z-]+\.data$/.test(path),
)

/** Our own build among them, where the build machine holds one. */
const OWN = GEN5_PATHS.ownCore
const CHECKED = existsSync(OWN) ? [...CORES, OWN] : CORES

const present = CORES.length > 0 && CORES.every((path) => existsSync(join(GEN5_PATHS.site, path)))

/** The files EmulatorJS's build scripts pack into each core (build.sh at the build's commit). */
const FILES = [
  'melonds_libretro.js',
  'melonds_libretro.wasm',
  'build.json',
  'core.json',
  'license.txt',
]

const short = (commit: string) => commit.slice(0, 7)

/** melonDS's libretro core builds its library version from its version and the short commit;
 * the manifest holds the version as "<version> (<short commit>)". */
const MELONDS_VERSION = `${COMPONENTS.melonds.version.split(' ')[0] ?? ''} ${short(MELONDS_SOURCE.commit)}`

const unpacked = new Map<string, SevenZipEntry[]>()

function filesOf(path: string): SevenZipEntry[] {
  let files = unpacked.get(path)
  if (files === undefined) {
    files = unpack7z(new Uint8Array(readFileSync(path === OWN ? OWN : join(GEN5_PATHS.site, path))))
    unpacked.set(path, files)
  }
  return files
}

function bytesOf(path: string, name: string): Buffer {
  const file = filesOf(path).find((entry) => entry.name === name)
  if (file === undefined) throw new Error(`${path} holds no ${name}`)
  return Buffer.from(file.bytes.buffer, file.bytes.byteOffset, file.bytes.length)
}

// Scene: CI must never pass with the cores' spec skipped.
it.runIf(Boolean(process.env.CI))('finds the four fetched cores under CI', () => {
  expect(present, 'the core builds under .cache/gen5/emulatorjs/site/data/cores').toBe(true)
})

// Scene: the core's commits are named by the core's own bytes, unpacked by our own code.
describe.skipIf(!present)('the fetched cores, unpacked by our 7z reader', () => {
  it('lists four core builds in the manifest', () => {
    expect(CORES).toHaveLength(4)
  })

  // An unpack of about 6 MB takes under a second on the build machine; under the full suite's
  // load it can take several, so each case allows 30 s.
  it.each(CHECKED)('unpacks the files of %s with every CRC held', { timeout: 30_000 }, (path) => {
    const files = filesOf(path)
    const names = path === OWN ? [...FILES, STAMP_FILE] : FILES
    expect(files.map((file) => file.name)).toEqual(names)
    expect(files.every((file) => !file.directory && file.bytes.length > 0)).toBe(true)
  })

  it.each(CHECKED)(
    "finds the manifest's commits in the wasm of %s",
    { timeout: 30_000 },
    (path) => {
      const wasm = bytesOf(path, 'melonds_libretro.wasm')
      expect(wasm.includes(MELONDS_VERSION), MELONDS_VERSION).toBe(true)
      expect(wasm.includes(short(RETROARCH_SOURCE.commit)), short(RETROARCH_SOURCE.commit)).toBe(
        true,
      )
    },
  )

  // Scene: the Emscripten and zlib pins rest on the core's own bytes. The compiler names itself
  // with its LLVM commit, and zlib's zlibVersion() answers its version as a C string.
  it.each(CHECKED)(
    "finds Emscripten's LLVM commit and zlib's version in the wasm of %s",
    { timeout: 30_000 },
    (path) => {
      const wasm = bytesOf(path, 'melonds_libretro.wasm')
      const llvm = /llvm-project ([0-9a-f]{40})\)/.exec(wasm.toString('latin1'))?.[1]
      expect(llvm).toBe(EMSCRIPTEN_LLVM_COMMIT)
      const zlib = COMPONENTS.zlib.version
      expect(zlib).toMatch(/^\d+\.\d+\.\d+$/)
      expect(wasm.includes(`\0${zlib}\0`), zlib).toBe(true)
    },
  )

  it('finds the same license.txt in all of them', { timeout: 60_000 }, () => {
    const [first, ...rest] = CHECKED.map((path) => bytesOf(path, 'license.txt'))
    expect(rest.every((licence) => first?.equals(licence))).toBe(true)
  })
})
