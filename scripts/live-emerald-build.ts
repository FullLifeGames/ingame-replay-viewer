// Emerald's live page as a production build (#194): Vite builds src/web/live/emerald/index.html
// under /live/emerald/, and the HTML step makes its base ./ so the four files it fetches come from
// the same place, and drops the viewer's link, which has no target on the live server. The page
// server (scripts/live-serve-routes.ts) answers the result. The build needs none of the game's
// outputs; the page reads them when a player picks a dump.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { build } from 'vite'

import { MODULE_BUILD_STEPS } from '../src/web/wasm/files.ts'
import {
  EMERALD_PAGE_FILE,
  EMERALD_PREFIX,
  type EmeraldFolders,
  missingEmerald,
} from './live-emerald-files.ts'
import { REPO_DIR } from './rom-paths.ts'

const WEB_DIR = join(REPO_DIR, 'src', 'web')
const BASE = /<base href="\.\.\/\.\.\/"\s*\/?>/
const VIEWER_LINK = /<a href="\.\/index\.html">The replay viewer<\/a>\s*·\s*/

/** `html` with the base ./ and without the link to the viewer; throws when it holds either not. */
export function emeraldPageHtml(html: string): string {
  if (!BASE.test(html)) throw new Error('live-emerald-build: the page has no base of ../../')
  if (!VIEWER_LINK.test(html)) {
    throw new Error('live-emerald-build: the page has no link to the replay viewer')
  }
  const slash = /<base href="\.\.\/\.\.\/"(\s*\/)?>/.exec(html)?.[1] === undefined ? '' : ' /'
  return html.replace(BASE, `<base href="./"${slash}>`).replace(VIEWER_LINK, '')
}

/** Builds the page into `outDir`, emptied first, with its HTML step done. */
async function buildEmeraldPage(outDir: string): Promise<void> {
  await build({
    configFile: false,
    root: WEB_DIR,
    base: EMERALD_PREFIX,
    cacheDir: `${outDir}-vite-cache`,
    logLevel: 'warn',
    worker: { format: 'es' },
    // mgba.js starts its pthread worker and loads its wasm from its own URL, so it is served as is.
    optimizeDeps: { exclude: ['@thenick775/mgba-wasm'] },
    build: {
      outDir,
      emptyOutDir: true,
      rolldownOptions: { input: join(WEB_DIR, 'live', 'emerald', 'index.html') },
    },
  })
  const page = join(outDir, EMERALD_PAGE_FILE)
  writeFileSync(page, emeraldPageHtml(readFileSync(page, 'utf8')))
}

/** Builds the page for the server when the game's outputs are there; else says what is missing and
 * how to build it, and returns false so the server goes on with Black 2 alone; a build that fails
 * does the same. */
export async function prepareEmerald(
  folders: EmeraldFolders,
  say: (line: string) => void,
  buildPage: (outDir: string) => Promise<void> = buildEmeraldPage,
): Promise<boolean> {
  const missing = missingEmerald(folders)
  if (missing.length > 0) {
    say(
      `live: Emerald is not served: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} ` +
        `missing from build/. Build them with ${MODULE_BUILD_STEPS}. Black 2 plays as before.`,
    )
    return false
  }
  try {
    await buildPage(folders.page)
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error)
    say(`live: Emerald is not served: its page did not build (${why}). Black 2 plays as before.`)
    return false
  }
  return true
}
