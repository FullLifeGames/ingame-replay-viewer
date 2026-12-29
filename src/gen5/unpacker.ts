// The Gen 5 page's unpacker of the emulator's core (#79) and the cores it may run (#266), by name:
// the worker script's file and path, which the page, the build, the manifest and both servers read,
// where each core answers, and the window.EJS_paths that sends EmulatorJS to the worker and to the
// core the page fetched. It imports nothing, so the page loads no decoder for it; the worker's
// logic is src/gen5/core-unpack.ts.

/** EmulatorJS's name for its 7z unpacker, by which window.EJS_paths maps it, and the name of the
 * page's own worker script that stands in for it. */
export const UNPACKER_SCRIPT = 'extract7z.js'

/** Where both servers answer the worker script: the page's root. */
export const UNPACKER_PATH = `/${UNPACKER_SCRIPT}`

/** The worker's source in the page's folder, which scripts/gen5-built.ts bundles. */
export const UNPACKER_ENTRY = 'extract7z.ts'

/** Where both servers answer EmulatorJS's own files. */
export const EMULATOR_DATA = '/emulatorjs/data/'

/** Where both servers answer our own build of the plain core (scripts/gen5-core-build.ts). */
export const OWN_CORE_PATH = '/gen5-core/melonds-wasm.data'

/** Whose build of the core runs: ours, or the one EmulatorJS publishes. */
export type CoreBuilder = 'own' | 'emulatorjs'

/** EmulatorJS's four builds of melonDS: with threads or without, and a legacy one of each for a
 * browser without WebGL 2. */
export type CoreKind = 'plain' | 'thread' | 'legacy' | 'thread legacy'

/** The core a page runs. */
export interface RunningCore {
  readonly kind: CoreKind
  readonly builder: CoreBuilder
}

interface CoreTry {
  readonly builder: CoreBuilder
  readonly path: string
}

/** What picks the core: the address's settings and what the browser can do. */
export interface CoreSettings {
  readonly threads: boolean
  readonly core: CoreBuilder
  readonly webgl2: boolean
}

/** The core a page with these settings runs: its kind, its file name in EmulatorJS, and the paths
 * of our own server that may hold it, the wanted one first. We build the plain one alone. */
export function coresFor({ threads, core, webgl2 }: CoreSettings): {
  kind: CoreKind
  file: string
  tries: readonly CoreTry[]
} {
  const kind = threads ? (webgl2 ? 'thread' : 'thread legacy') : webgl2 ? 'plain' : 'legacy'
  const file = `melonds${threads ? '-thread' : ''}${webgl2 ? '' : '-legacy'}-wasm.data`
  const published: CoreTry = { builder: 'emulatorjs', path: `${EMULATOR_DATA}cores/${file}` }
  if (kind !== 'plain' || core === 'emulatorjs') return { kind, file, tries: [published] }
  return { kind, file, tries: [{ builder: 'own', path: OWN_CORE_PATH }, published] }
}

/** The status line's sentence on the core that runs, for a page whose address asks for `asked`. */
export function coreSentence({ kind, builder }: RunningCore, asked: CoreBuilder): string {
  const whose = builder === 'own' ? 'our own' : "EmulatorJS's"
  const line = `Black 2 is running on the ${kind} core, ${whose} build.`
  const lost = kind === 'plain' && asked === 'own' && builder !== 'own'
  return lost ? `${line} The page could not get our own.` : line
}

/** What the page sets as window.EJS_paths: EmulatorJS's 7z unpacker resolves to the page's own
 * worker and its core to the one the page fetched; every other file of EmulatorJS stays where its
 * data path puts it. */
export function emulatorPaths(core: { file: string; url: string }): Record<string, string> {
  return { [UNPACKER_SCRIPT]: UNPACKER_PATH, [core.file]: core.url }
}
