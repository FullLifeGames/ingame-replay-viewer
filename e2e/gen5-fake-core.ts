// A stand-in for the Gen 5 page's game, for the specs that run without the dump: a header of our
// own, and in EmulatorJS's place a loader that only reports the game's start. No core runs, so no
// frame is drawn and no state is kept: the page's own steps up to the first frame are what a spec
// sees.
import type { Page } from '@playwright/test'

import { GAME_CODE_OFFSET, HEADER_SIZE } from '../src/gen5/nds-header.ts'

/** Like EmulatorJS, it empties its element at the start. */
const LOADER = [
  "document.querySelector('#game').replaceChildren()",
  'window.EJS_emulator = { pause() {}, on() {} }',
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
