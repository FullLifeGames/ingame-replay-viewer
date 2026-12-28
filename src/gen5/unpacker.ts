// The Gen 5 page's unpacker of the emulator's core (#79), by name: the worker script's file and
// path, which the page, the build, the manifest and both servers read, and the window.EJS_paths
// that sends EmulatorJS to it and to our own build of the core (#266). It imports nothing, so the page loads no decoder for it; the
// worker's logic is src/gen5/core-unpack.ts.

/** EmulatorJS's name for its 7z unpacker, by which window.EJS_paths maps it, and the name of the
 * page's own worker script that stands in for it. */
export const UNPACKER_SCRIPT = 'extract7z.js'

/** Where both servers answer the worker script: the page's root. */
export const UNPACKER_PATH = `/${UNPACKER_SCRIPT}`

/** The worker's source in the page's folder, which scripts/gen5-built.ts bundles. */
export const UNPACKER_ENTRY = 'extract7z.ts'

/** EmulatorJS's name for melonDS without threads on WebGL 2, and where both servers answer our own
 * build of it (scripts/gen5-core-build.ts). */
const PLAIN_CORE = 'melonds-wasm.data'
export const OWN_CORE_PATH = `/gen5-core/${PLAIN_CORE}`

/** Whose build of the core runs: ours, or the one EmulatorJS publishes. */
export type CoreBuilder = 'own' | 'emulatorjs'

/** What the page sets as window.EJS_paths: EmulatorJS's 7z unpacker resolves to the page's own
 * worker and the plain core to our own build unless `core` says EmulatorJS's; every other file of
 * EmulatorJS stays where its data path puts it. */
export function emulatorPaths(core: CoreBuilder): Record<string, string> {
  const own = core === 'own' ? { [PLAIN_CORE]: OWN_CORE_PATH } : {}
  return { [UNPACKER_SCRIPT]: UNPACKER_PATH, ...own }
}
