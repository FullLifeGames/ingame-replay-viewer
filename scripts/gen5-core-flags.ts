// The builds of the Gen 5 page's core that scripts/gen5-core-build.ts makes (#266): the flags of
// each, the command lines of EmulatorJS's scripts with them, and the folders under
// build/gen5/core/.
import { join } from 'node:path'

import type { Source } from './gen5-manifest.ts'
import { MELONDS_SOURCE } from './gen5-pins.ts'
import { STAMP_FILE } from './gen5-own-core.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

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
export const TARGET = 'melonds_libretro'
/** What EmulatorJS's core archive holds, in its order, and the build's stamp (gen5-own-core.ts). */
export const PACKED = [
  `${TARGET}.js`,
  `${TARGET}.wasm`,
  'build.json',
  'core.json',
  'license.txt',
  STAMP_FILE,
] as const

export const folderOf = (build: CoreBuild) => join(GEN5_PATHS.core, build.id)
export const namesFile = (build: CoreBuild) => join(folderOf(build), 'names.json')
export const checkoutOf = (build: CoreBuild, source: Source) =>
  join(
    GEN5_PATHS.core,
    build.lto === true && source === MELONDS_SOURCE ? 'src-lto' : 'src',
    source.name,
  )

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

/** What a build adds to EmulatorJS's own arguments, as the licences page prints it: the lists by
 * their names in place of the file that hands them to the linker. */
export function addedFlags(build: CoreBuild): string[] {
  const names = build.names ? [`-s${build.names.setting}=${build.names.list.join(',')}`] : []
  const settings = (build.settings ?? []).map((setting) => `-s${setting}`)
  return [
    '--emit-symbol-map',
    ...settings,
    ...names,
    ...(build.lto === true ? ['-flto', 'LTO=1'] : []),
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
