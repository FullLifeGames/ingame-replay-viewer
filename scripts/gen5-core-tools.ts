// The compiler and the clean checkouts of our own core's build (#266, scripts/gen5-core-build.ts):
// Emscripten's release archive, pinned by its hash and unpacked once into .cache/gen5/emsdk/, and a
// checkout without anything an earlier build left in it.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import { GEN5_PATHS } from './gen5-paths.ts'

/** Emscripten 4.0.8 for Linux: the release whose LLVM commit the published core names
 * (scripts/gen5-pins.ts). The hash was read on 28.12.2026. */
const RELEASES = 'https://storage.googleapis.com/webassembly/emscripten-releases-builds/linux'
const EMSCRIPTEN = {
  url: `${RELEASES}/56f86607aeb458086e72f23188789be2ee0e971a/wasm-binaries.tar.xz`,
  sha256: '7b50b2b40f80d4531ae29a0a5b902eca41552e04815f59880a122ac81e8f269d',
}

export const EMSCRIPTEN_DIR = join(GEN5_PATHS.emsdk, 'install/emscripten')
export const EM_CONFIG = join(GEN5_PATHS.emsdk, 'config')

async function sha256Of(file: string): Promise<string> {
  const hash = createHash('sha256')
  await pipeline(createReadStream(file), hash)
  return hash.digest('hex')
}

/** The archive at `file` with the hash `pinned`, fetched where none stands there. A download gets
 * its name once it is whole, and an archive with another hash goes. */
export async function pinnedArchive(
  file: string,
  pinned: string,
  download: (to: string) => Promise<void>,
): Promise<void> {
  if (!existsSync(file)) {
    await download(`${file}.part`)
    renameSync(`${file}.part`, file)
  }
  const sha256 = await sha256Of(file)
  if (sha256 === pinned) return
  rmSync(file)
  throw new Error(
    `gen5-core-build: ${file} had the hash ${sha256}, not the pinned ${pinned}. ` +
      'The script removed it; run the script again to fetch it anew.',
  )
}

async function fetchTools(to: string): Promise<void> {
  const { ok, status, body } = await fetch(EMSCRIPTEN.url)
  if (!ok || !body) throw new Error(`gen5-core-build: ${String(status)} for ${EMSCRIPTEN.url}`)
  await pipeline(Readable.fromWeb(body), createWriteStream(to))
}

/** Fetches, checks and unpacks the compiler once; its own tests stay in the archive. */
export async function placeTools(): Promise<void> {
  if (existsSync(EM_CONFIG)) return
  mkdirSync(GEN5_PATHS.emsdk, { recursive: true })
  const archive = join(GEN5_PATHS.emsdk, 'wasm-binaries.tar.xz')
  await pinnedArchive(archive, EMSCRIPTEN.sha256, fetchTools)
  const without = ['test', 'docs', '.github'].map((d) => `--exclude=install/emscripten/${d}`)
  execFileSync('tar', ['-xJf', archive, '-C', GEN5_PATHS.emsdk, ...without])
  rmSync(archive)
  const install = join(GEN5_PATHS.emsdk, 'install')
  const lines = [
    `LLVM_ROOT = '${install}/bin'`,
    `BINARYEN_ROOT = '${install}'`,
    `NODE_JS = '${process.execPath}'`,
  ]
  writeFileSync(EM_CONFIG, `${lines.join('\n')}\n`)
}

/** Takes every file that git does not keep out of the checkout `dir`: make would take the objects
 * of a build with other flags for its own. */
export function cleanCheckout(dir: string): void {
  execFileSync('git', ['-C', dir, 'clean', '-ffdxq'])
}
