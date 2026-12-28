// Our own build of the Gen 5 page's core (#266): EmulatorJS's melonDS and RetroArch at the pins the
// licences page names (scripts/gen5-pins.ts), with EmulatorJS's own make arguments and other flags
// for Emscripten's Asyncify, whose checks cost EmulatorJS's published build speed. No source file
// changes; scripts/gen5-core-flags.ts holds the flags. Each build lands packed in
// build/gen5/core/<build>/ with a stamp of its flags, commit and day (scripts/gen5-own-core.ts),
// and --serve copies one to where the servers take it from. Nothing of it is committed. Commit
// first: the licences page names the commit, and says so when the tree had changes. Each build
// starts from clean checkouts, since the builds share them.
// Needs git's repositories of scripts/gen5-sources.ts, make, python3 and 7z, on Linux x86-64.
// scripts/gen5-core-tools.ts places the compiler.
// Without an argument it builds and serves the fast one, `wait`.
// Usage: node scripts/gen5-core-build.ts [<build>...] [--serve <build>]
import { execFileSync, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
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
import { cleanCheckout, EM_CONFIG, EMSCRIPTEN_DIR, placeTools } from './gen5-core-tools.ts'
import { gitReader } from './gen5-licences-git.ts'
import { viewerStamp } from './gen5-licences-read.ts'
import type { Source } from './gen5-manifest.ts'
import { type CoreStamp, STAMP_FILE } from './gen5-own-core.ts'
import { BUILD_SOURCE, MELONDS_SOURCE, RETROARCH_SOURCE } from './gen5-pins.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

export const SOURCES_BUILT: readonly Source[] = [MELONDS_SOURCE, RETROARCH_SOURCE]

/** What is wrong with a checkout of `source` at `head` with `changed`, git's list of changes. */
export function checkoutFault(source: Source, head: string, changed: string): string | undefined {
  if (head !== source.commit)
    return `${source.name}: the checkout is at ${head}, not the pinned ${source.commit}`
  return changed.trim() === ''
    ? undefined
    : `${source.name}: the checkout has changed files: ${changed}`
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

const EMCC = join(EMSCRIPTEN_DIR, 'emcc')

/** `source` checked out at its pin from its bare repository, with nothing an earlier build left, or
 * refused when a file of it changed. */
function placeCheckout(build: CoreBuild, source: Source): string {
  const dir = checkoutOf(build, source)
  if (!existsSync(dir)) {
    const bare = join(GEN5_PATHS.sources, 'git', `${source.name}.git`)
    git('init', '-q', dir)
    git('-C', dir, 'fetch', '-q', '--depth', '1', bare, `refs/pins/${source.name}`)
    git('-C', dir, 'checkout', '-q', '--detach', 'FETCH_HEAD')
  }
  const status = git('-C', dir, 'status', '--porcelain', '--untracked-files=no')
  refuse(checkoutFault(source, git('-C', dir, 'rev-parse', 'HEAD'), status))
  cleanCheckout(dir)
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
