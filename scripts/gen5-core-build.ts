// Our own build of the Gen 5 page's core (#266): EmulatorJS's melonDS and RetroArch at the pins the
// licences page names (scripts/gen5-pins.ts), with EmulatorJS's own make arguments and other flags
// for Emscripten's Asyncify, whose checks cost EmulatorJS's published build speed. No source file
// changes. Each build lands packed in build/gen5/core/<build>/; --serve copies one to where the
// servers answer it. Nothing of it is committed.
// Needs git's repositories of scripts/gen5-sources.ts, make, python3 and 7z. The compiler comes
// from Emscripten's own release archive, pinned by its hash, into .cache/gen5/emsdk/.
// Usage: node scripts/gen5-core-build.ts <build>... [--serve <build>]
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
import { gitReader } from './gen5-licences-git.ts'
import type { Source } from './gen5-manifest.ts'
import { BUILD_SOURCE, MELONDS_SOURCE, RETROARCH_SOURCE } from './gen5-pins.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** Emscripten 4.0.8 for Linux: the release whose LLVM commit the published core names
 * (scripts/gen5-pins.ts). The hash was read on 28.12.2026. */
const EMSCRIPTEN = {
  url: 'https://storage.googleapis.com/webassembly/emscripten-releases-builds/linux/56f86607aeb458086e72f23188789be2ee0e971a/wasm-binaries.tar.xz',
  sha256: '7b50b2b40f80d4531ae29a0a5b902eca41552e04815f59880a122ac81e8f269d',
}

export const SOURCES_BUILT: readonly Source[] = [MELONDS_SOURCE, RETROARCH_SOURCE]

export interface CoreBuild {
  readonly id: string
  /** Names or patterns for Asyncify's list, in the setting that takes it. */
  readonly names?: { readonly setting: string; readonly list: readonly string[] }
  /** Emscripten's further settings for the linker. */
  readonly settings?: readonly string[]
  /** melonDS compiled for link-time optimisation, in a checkout of its own, and linked with it. */
  readonly lto?: boolean
}

/** The functions on the stack while the core waits for the sound: read in a running battle from
 * the calls of Emscripten's sleep, by the names of the build's own symbol list. No other call
 * sleeps in the plain core. The linker finds no way through the calls by pointer among them. */
const SOUND_WAIT = [
  'dynCall_*',
  'emscripten_mainloop',
  'core_run',
  'retro_run',
  'audio_driver_sample',
  'audio_driver_sample_batch',
  'audio_driver_flush',
  'al_write',
]

/** The emulated console's classes, which run hot and never wait. */
const CONSOLE = ['ARM*', 'NDS::*', 'GPU*', 'void GPU*', 'SPU::*', 'DMA::*', 'void DMA::*']

export const BUILDS = {
  /** EmulatorJS's own flags: full Asyncify. */
  stock: { id: 'stock' },
  /** Full Asyncify without the emulated console. */
  hot: { id: 'hot', names: { setting: 'ASYNCIFY_REMOVE', list: CONSOLE } },
  /** Asyncify on the wait for the sound alone. */
  wait: {
    id: 'wait',
    names: { setting: 'ASYNCIFY_ADD', list: SOUND_WAIT },
    settings: ['ASYNCIFY_IGNORE_INDIRECT=1'],
  },
  /** The same with link-time optimisation of the core. */
  lto: {
    id: 'lto',
    names: { setting: 'ASYNCIFY_ADD', list: SOUND_WAIT },
    settings: ['ASYNCIFY_IGNORE_INDIRECT=1'],
    lto: true,
  },
} as const satisfies Readonly<Record<string, CoreBuild>>

const JOBS = '-j4'
const TARGET = 'melonds_libretro'
/** What EmulatorJS's core archive holds, in its order. */
export const PACKED = [
  `${TARGET}.js`,
  `${TARGET}.wasm`,
  'build.json',
  'core.json',
  'license.txt',
] as const

const folderOf = (build: CoreBuild) => join(GEN5_PATHS.core, build.id)
const namesFile = (build: CoreBuild) => join(folderOf(build), 'names.json')
const checkoutOf = (build: CoreBuild, source: Source) =>
  join(
    GEN5_PATHS.core,
    build.lto === true && source === MELONDS_SOURCE ? 'src-lto' : 'src',
    source.name,
  )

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

/** melonDS's make, as EmulatorJS's build.sh calls it. */
export function coreMake(build: CoreBuild, emcc: string): string[] {
  const lto =
    build.lto === true ? [`CC=${emcc} -flto`, `CXX=${emcc.replace(/cc$/, '++')} -flto`] : []
  return ['make', JOBS, '-f', 'Makefile', 'platform=emscripten', ...lto]
}

/** RetroArch's make, as its build-emulatorjs.sh calls it for a plain core; what a build adds goes
 * to the linker. */
export function frontMake(build: CoreBuild, emcc: string): string[] {
  const names = build.names ? [`-s${build.names.setting}=@${namesFile(build)}`] : []
  const settings = (build.settings ?? []).map((setting) => `-s${setting}`)
  return [
    'make',
    JOBS,
    '-f',
    'Makefile.emulatorjs',
    'HAVE_CHD=1',
    'HAVE_THREADS=0',
    'PTHREAD_POOL_SIZE=0',
    'ASYNC=1',
    'HAVE_OPENGLES3=1',
    'STACK_SIZE=4194304',
    'INITIAL_HEAP=134217728',
    `TARGET=${TARGET}.js`,
    ...(build.lto === true ? ['LTO=1'] : []),
    `LD=${[emcc, '--emit-symbol-map', ...settings, ...names].join(' ')}`,
  ]
}

/** 7z's two calls, as EmulatorJS's scripts pack a core. */
export function packSteps(build: CoreBuild): string[][] {
  const folder = folderOf(build)
  const add = (files: readonly string[]) => [
    'a',
    '-t7z',
    join(folder, 'melonds-wasm.data'),
    ...files.map((file) => join(folder, file)),
  ]
  return [add(PACKED.slice(0, 2)), add(PACKED.slice(2))]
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

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { serve: { type: 'string' } },
  })
  const builds = positionals.map(buildOf)
  const served = values.serve === undefined ? undefined : buildOf(values.serve)
  await placeTools()
  for (const build of builds) {
    compile(build)
    pack(build)
  }
  if (served) copyFileSync(join(folderOf(served), 'melonds-wasm.data'), GEN5_PATHS.ownCore)
}

if (import.meta.main) await main()
