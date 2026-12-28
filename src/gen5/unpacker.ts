// The Gen 5 page's unpacker of the emulator's core (#79) and the cores it may run (#266), by name:
// the worker script's file and path, which the page, the build, the manifest and both servers read,
// where each core answers, and the window.EJS_paths that sends EmulatorJS to the worker and to the
// core the page fetched. It imports nothing, so the page loads no decoder for it; the worker's logic
// is src/gen5/core-unpack.ts.

/** EmulatorJS's name for its 7z unpacker, by which window.EJS_paths maps it, and the name of the
 * page's own worker script that stands in for it. */
export const UNPACKER_SCRIPT = 'extract7z.js'

/** Where both servers answer the worker script: the page's root. */
export const UNPACKER_PATH = `/${UNPACKER_SCRIPT}`

/** The worker's source in the page's folder, which scripts/gen5-built.ts bundles. */
export const UNPACKER_ENTRY = 'extract7z.ts'

/** Where both servers answer EmulatorJS's own files. */
export const EMULATOR_DATA = '/emulatorjs/data/'

/** EmulatorJS's names for melonDS on WebGL 2, without threads and with them, and where both servers
 * answer our own build of the plain one (scripts/gen5-core-build.ts). */
const PLAIN_CORE = 'melonds-wasm.data'
const THREAD_CORE = 'melonds-thread-wasm.data'
export const OWN_CORE_PATH = `/gen5-core/${PLAIN_CORE}`

/** Whose build of the core runs: ours, or the one EmulatorJS publishes. */
export type CoreBuilder = 'own' | 'emulatorjs'

interface CoreTry {
  readonly builder: CoreBuilder
  readonly path: string
}

/** The core a page with these settings runs: its file name in EmulatorJS, and the paths of our own
 * server that may hold it, the wanted one first. */
export function coresFor(settings: { threads: boolean; core: CoreBuilder }): {
  file: string
  tries: readonly CoreTry[]
} {
  const file = settings.threads ? THREAD_CORE : PLAIN_CORE
  const published: CoreTry = { builder: 'emulatorjs', path: `${EMULATOR_DATA}cores/${file}` }
  if (settings.threads || settings.core === 'emulatorjs') return { file, tries: [published] }
  return { file, tries: [{ builder: 'own', path: OWN_CORE_PATH }, published] }
}

/** What the page sets as window.EJS_paths: EmulatorJS's 7z unpacker resolves to the page's own
 * worker and its core to the one the page fetched; every other file of EmulatorJS stays where its
 * data path puts it. */
export function emulatorPaths(core: { file: string; url: string }): Record<string, string> {
  return { [UNPACKER_SCRIPT]: UNPACKER_PATH, [core.file]: core.url }
}
