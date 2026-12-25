// The names the page server serves for Emerald's page (#194), under /live/emerald/: the built page,
// its assets, its licences page and the four files the page fetches by its base, from the build's
// outputs. Never the built module (irv-emerald.wasm), a game or any other file of build/ (ADR 0002).
import { extname, join } from 'node:path'
import { statSync } from 'node:fs'

import { EMERALD_LIVE_PATH } from '../src/web/practice/live-names.ts'
import { ROM_FILES } from '../src/web/rom-files.ts'
import { WASM_FILES } from '../src/web/wasm/files.ts'
import { inFolder } from './gen5-files.ts'
import { OUTPUT_NAMES } from './rom-outputs.ts'
import { buildPaths, REPO_DIR } from './rom-paths.ts'
import { wasmPaths } from './wasm-compile.ts'
import { LINK_OUTPUTS } from './wasm-link.ts'
import { WASM_OUTPUT_NAMES } from './wasm-outputs.ts'

/** Where Emerald's page answers on the live server. */
export const EMERALD_PREFIX = EMERALD_LIVE_PATH
/** The page's own file in its build, which Vite writes under the page's path in src/web/. */
export const EMERALD_PAGE_FILE = join('live', 'emerald', 'index.html')
const ASSETS = 'assets/'
const LICENCES = 'licences.html'

/** The folders the routes read: the built page, and the ROM and module outputs. */
export interface EmeraldFolders {
  /** Vite's output for the page (scripts/live-emerald-build.ts). */
  page: string
  /** build/rom/: the patch and the slot description. */
  rom: string
  /** build/wasm/: the glue and the module's patch. */
  wasm: string
}

/** The folders of one user's live pages (LIVE_FOLDERS): the page builds beside them, the outputs
 * come from build/rom/ and build/wasm/. */
export function emeraldFolders(pages: string): EmeraldFolders {
  return {
    page: `${pages}-emerald`,
    rom: buildPaths().outDir,
    wasm: wasmPaths(REPO_DIR).out,
  }
}

/** The four files, by the path the page asks for and the file in its folder. */
function served(folders: EmeraldFolders): Map<string, string> {
  return new Map([
    [ROM_FILES.patch, join(folders.rom, OUTPUT_NAMES.patch)],
    [ROM_FILES.slot, join(folders.rom, OUTPUT_NAMES.slot)],
    [WASM_FILES.glue, join(folders.wasm, LINK_OUTPUTS.js)],
    [WASM_FILES.patch, join(folders.wasm, WASM_OUTPUT_NAMES.patch)],
  ])
}

/** The file for a request path under EMERALD_PREFIX, or undefined for any other name. */
export function emeraldFileFor(path: string, folders: EmeraldFolders): string | undefined {
  if (!path.startsWith(EMERALD_PREFIX)) return undefined
  const inside = path.slice(EMERALD_PREFIX.length)
  if (extname(inside) === '.gba') return undefined
  if (inside === '') return join(folders.page, EMERALD_PAGE_FILE)
  if (inside === LICENCES) return join(folders.page, LICENCES)
  if (inside.startsWith(ASSETS) && inside.length > ASSETS.length) {
    return inFolder(join(folders.page, ASSETS), inside.slice(ASSETS.length))
  }
  return served(folders).get(inside)
}

/** The outputs of the four that are not in their folders, as the paths the page asks for. */
export function missingEmerald(folders: EmeraldFolders): string[] {
  return [...served(folders)]
    .filter(([, file]) => statSync(file, { throwIfNoEntry: false })?.isFile() !== true)
    .map(([name]) => name)
}
