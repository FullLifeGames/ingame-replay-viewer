// Our own build of the Gen 5 page's core (#266): EmulatorJS's melonDS and RetroArch at the pins the
// licences page names (scripts/gen5-pins.ts), with EmulatorJS's own make arguments and other flags
// for Emscripten's Asyncify, whose checks cost EmulatorJS's published build speed. No source file
// changes; scripts/gen5-core-flags.ts holds the flags. Each build lands packed in
// build/gen5/core/<build>/ with a stamp of its flags, commit and day (scripts/gen5-own-core.ts), and
// --serve copies one to where the servers take it from. Nothing of it is committed. Commit first: the
// licences page names the commit, and says so when the tree had changes.
// Needs git's repositories of scripts/gen5-sources.ts, make, python3 and 7z. The compiler comes
// from Emscripten's own release archive, pinned by its hash, into .cache/gen5/emsdk/.
// Without an argument it builds and serves the fast one, `wait`.
// Usage: node scripts/gen5-core-build.ts [<build>...] [--serve <build>]
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { parseArgs } from 'node:util'

import { type SevenZipEntry, unpack7z } from '../src/gen5/seven-zip.ts'
import {
  addedFlags,
  BUILDS,
  checkoutOf,
  type CoreBuild,
  coreMake,
  folderOf,
  frontMake,
  namesFile,
  PACKED,
  packSteps,
  TARGET,
} from './gen5-core-flags.ts'
import { gitReader } from './gen5-licences-git.ts'
import { viewerStamp } from './gen5-licences-read.ts'
import type { Source } from './gen5-manifest.ts'
import { type CoreStamp, STAMP_FILE } from './gen5-own-core.ts'
import { BUILD_SOURCE, MELONDS_SOURCE, RETROARCH_SOURCE } from './gen5-pins.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** Emscripten 4.0.8 for Linux: the release whose LLVM commit the published core names
 * (scripts/gen5-pins.ts). The hash was read on 28.12.2026. */
const EMSCRIPTEN = {
  url: 'https://storage.googleapis.com/webassembly/emscripten-releases-builds/linux/56f86607aeb458086e72f23188789be2ee0e971a/wasm-binaries.tar.xz',
  sha256: '7b50b2b40f80d4531ae29a0a5b902eca41552e04815f59880a122ac81e8f269d',
}

export const SOURCES_BUILT: readonly Source[] = [MELONDS_SOURCE, RETROARCH_SOURCE]

/** What is wrong with a checkout of `source` at `head` with `changed`, git's list of changes. */
export function checkoutFault(source: Source, head: string, changed: string): string | undefined {
  if (head !== source.commit)
    return `${source.name}: the checkout is at ${head}, not the pinned ${source.commit}`
  return changed.trim() === ''
    ? undefined
    : `${source.name}: the checkout has changed files: ${changed}`
}

export function toolsFault(sha256: string): string | undefined {
  return sha256 === EMSCRIPTEN.sha256
    ? undefined
    : `emscripten 4.0.8: the archive has ${sha256}, not the pinned ${EMSCRIPTEN.sha256}`
}

/** Names the first of PACKED that `files`, read by the page's decoder, lacks or holds empty. */
export function packFault(files: readonly SevenZipEntry[]): string | undefined {
  const lacking = PACKED.find((name) => !files.some((f) => f.name === name && f.bytes.length > 0))
  return lacking === undefined ? undefined : `the packed core lacks ${lacking}`
}

/** melonDS's entry of the build scripts' cores.json, in one line. */
export function coreJson(cores: string): string {
  const entry = (JSON.parse(cores) as { name: string }[]).find(({ name }) => name === 'melonds')
  if (!entry) throw new Error('gen5-core-build: cores.json names no melonds')
  return JSON.stringify(entry)
}

const say = (line: string) => process.stdout.write(`gen5-core-build: ${line}\n`)
const refuse = (fault: string | undefined) => {
  if (fault !== undefined) throw new Error(`gen5-core-build: ${fault}`)
}
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()

const EMSCRIPTEN_DIR = join(GEN5_PATHS.emsdk, 'install/emscripten')
const EMCC = join(EMSCRIPTEN_DIR, 'emcc')
const EM_CONFIG = join(GEN5_PATHS.emsdk, 'config')

async function sha256Of(file: string): Promise<string> {
  const hash = createHash('sha256')
  await pipeline(createReadStream(file), hash)
  return hash.digest('hex')
}

/** Fetches, checks and unpacks the compiler once; its own tests stay in the archive. */
async function placeTools(): Promise<void> {
  if (existsSync(EM_CONFIG)) return
  mkdirSync(GEN5_PATHS.emsdk, { recursive: true })
  const archive = join(GEN5_PATHS.emsdk, 'wasm-binaries.tar.xz')
  if (!existsSync(archive)) {
    const { ok, status, body } = await fetch(EMSCRIPTEN.url)
    if (!ok || !body) throw new Error(`gen5-core-build: ${String(status)} for ${EMSCRIPTEN.url}`)
    await pipeline(Readable.fromWeb(body), createWriteStream(archive))
  }
  refuse(toolsFault(await sha256Of(archive)))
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

/** `source` checked out at its pin from its bare repository, or refused when it is not clean. */
function placeCheckout(build: CoreBuild, source: Source): string {
  const dir = checkoutOf(build, source)
  if (!existsSync(dir)) {
    const bare = join(GEN5_PATHS.sources, 'git', `${source.name}.git`)
    git('init', '-q', dir)
    git('-C', dir, 'fetch', '-q', '--depth', '1', bare, `refs/pins/${source.name}`)
    git('-C', dir, 'checkout', '-q', '--detach', 'FETCH_HEAD')
  }
  const changed = git('-C', dir, 'status', '--porcelain', '--untracked-files=no')
  refuse(checkoutFault(source, git('-C', dir, 'rev-parse', 'HEAD'), changed))
  return dir
}

/** Runs `args` through emmake in `cwd`, its output in the build's folder. */
function emmake(build: CoreBuild, name: string, args: readonly string[], cwd: string): void {
  const started = performance.now()
  const log = join(folderOf(build), `${name}.log`)
  const out = openSync(log, 'w')
  const { status } = spawnSync('python3', [join(EMSCRIPTEN_DIR, 'emmake.py'), ...args], {
    cwd,
    env: { ...process.env, EM_CONFIG, PATH: `${EMSCRIPTEN_DIR}:${process.env.PATH ?? ''}` },
    stdio: ['ignore', out, out],
  })
  if (status !== 0) throw new Error(`gen5-core-build: ${name} of ${build.id} failed, see ${log}`)
  const seconds = ((performance.now() - started) / 1000).toFixed(0)
  say(`${build.id}: ${name} in ${seconds} s: ${args.join(' ')}`)
}

function compile(build: CoreBuild): void {
  const [melonds, retroarch] = SOURCES_BUILT.map((source) => placeCheckout(build, source))
  if (melonds === undefined || retroarch === undefined) return
  const folder = folderOf(build)
  mkdirSync(folder, { recursive: true })
  if (build.names) writeFileSync(namesFile(build), JSON.stringify(build.names.list))
  emmake(build, 'core', coreMake(build, EMCC), melonds)
  copyFileSync(join(melonds, `${TARGET}_emscripten.bc`), join(retroarch, 'libretro_emscripten.a'))
  rmSync(join(retroarch, `${TARGET}.js`), { force: true })
  emmake(build, 'front', frontMake(build, EMCC), retroarch)
  for (const file of [`${TARGET}.js`, `${TARGET}.wasm`, `${TARGET}.js.symbols`])
    copyFileSync(join(retroarch, file), join(folder, file))
  copyFileSync(join(melonds, 'LICENSE'), join(folder, 'license.txt'))
}

function pack(build: CoreBuild): void {
  const read = gitReader(GEN5_PATHS.sources)
  const folder = folderOf(build)
  writeFileSync(join(folder, 'core.json'), coreJson(read(BUILD_SOURCE, 'cores.json')))
  writeFileSync(join(folder, 'build.json'), read(BUILD_SOURCE, 'build.json'))
  const stamp: CoreStamp = { build: build.id, flags: addedFlags(build), ...viewerStamp() }
  writeFileSync(join(folder, STAMP_FILE), JSON.stringify(stamp))
  const packed = join(folder, 'melonds-wasm.data')
  rmSync(packed, { force: true })
  for (const step of packSteps(build)) execFileSync('7z', step, { stdio: 'ignore' })
  refuse(packFault(unpack7z(readFileSync(packed))))
  const size = (file: string) => String(statSync(join(folder, file)).size)
  say(`${build.id}: wasm ${size(`${TARGET}.wasm`)} bytes, packed ${size('melonds-wasm.data')}`)
}

function buildOf(id: string): CoreBuild {
  const build = Object.values<CoreBuild>(BUILDS).find((one) => one.id === id)
  if (!build) throw new Error(`gen5-core-build: no build ${id}; ${Object.keys(BUILDS).join(', ')}`)
  return build
}

/** What a command line builds, and which build it hands to the servers. */
export function jobOf(args: readonly string[]): { builds: CoreBuild[]; served?: CoreBuild } {
  if (args.length === 0) return { builds: [BUILDS.wait], served: BUILDS.wait }
  const { positionals, values } = parseArgs({
    args: [...args],
    allowPositionals: true,
    options: { serve: { type: 'string' } },
  })
  const builds = positionals.map(buildOf)
  return values.serve === undefined ? { builds } : { builds, served: buildOf(values.serve) }
}

async function main(): Promise<void> {
  const { builds, served } = jobOf(process.argv.slice(2))
  await placeTools()
  for (const build of builds) {
    compile(build)
    pack(build)
  }
  if (served) copyFileSync(join(folderOf(served), 'melonds-wasm.data'), GEN5_PATHS.ownCore)
}

if (import.meta.main) await main()
