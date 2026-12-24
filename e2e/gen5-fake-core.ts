// A stand-in for the Gen 5 page's game, for the specs that run without the dump: a header of our
// own, and in EmulatorJS's place a loader that only reports the game's start. No core runs, so no
// frame is drawn and no state is kept: the page's own steps up to the first frame are what a spec
// sees.
import type { Page } from '@playwright/test'

import { GAME_CODE_OFFSET, HEADER_SIZE } from '../src/gen5/nds-header.ts'

/** Like EmulatorJS, it empties its element at the start and then focuses it, as it does again on a
 * press into it, unless `noAutoFocus` is set; the report of the start comes after. */
const LOADER = [
  "const box = document.querySelector('#game')",
  'box.replaceChildren()',
  'box.tabIndex = -1',
  'const config = { noAutoFocus: window.EJS_noAutoFocus }',
  'const focus = () => { if (config.noAutoFocus !== true) box.focus() }',
  "box.addEventListener('mousedown', focus)",
  'focus()',
  'window.EJS_emulator = { pause() {}, on() {}, config, elements: { parent: box } }',
  'window.EJS_onGameStart()',
].join('\n')

/** A header of our own: the game's public code at its place, zeros elsewhere. */
export function header(): Buffer {
  const bytes = Buffer.alloc(HEADER_SIZE)
  bytes.write('IREO', GAME_CODE_OFFSET, 'ascii')
  return bytes
}

/** Picks the header as the dump. */
export async function pickDump(page: Page): Promise<void> {
  await page.locator('#dump').setInputFiles({
    name: 'header.nds',
    mimeType: 'application/octet-stream',
    buffer: header(),
  })
}

/** Answers EmulatorJS's loader with the stand-in; call it before the dump is picked. */
export async function fakeCore(page: Page): Promise<void> {
  await page.route('**/emulatorjs/data/loader.js', (route) =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: LOADER }),
  )
}
