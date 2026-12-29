// The battle room's look at the game where the emulator does not start (#266).
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { NO_START, NO_WEBGL } from './room-note'
import { failedStart, watchGame } from './room-watch'

let page: Record<string, unknown>
let webgl: object | null
beforeEach(() => {
  webgl = {}
  page = { gen5: { started: () => false, frames: () => 0 } }
  vi.stubGlobal('window', page)
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => webgl }) })
})
afterEach(() => vi.unstubAllGlobals())

// Scene: the server gives no core, so EmulatorJS never comes to say that it failed.
it('says that the game did not start, and lets the player close it', () => {
  const game = watchGame()
  expect(game.look(false)).toEqual({ note: undefined, over: false })
  game.noStart()
  expect(game.look(false)).toEqual({ note: { kind: 'failed', text: NO_START }, over: true })
})

it('names WebGL where EmulatorJS gave up for want of it', () => {
  webgl = null
  page.EJS_emulator = { failedToStart: true }
  expect(watchGame().look(false).note).toEqual({ kind: 'failed', text: NO_WEBGL })
})

// The status line of the page, and the note of the room where the page stands in one.
it('says why on the page, and tells the room', () => {
  const say = vi.fn<(sentence: string) => void>()
  const noStart = vi.fn<() => void>()
  failedStart(say, () => undefined)('No core.')
  expect(say).toHaveBeenLastCalledWith('No core.')
  failedStart(say, () => ({ noStart }))('No core here.')
  expect(say).toHaveBeenLastCalledWith('No core here.')
  expect(noStart).toHaveBeenCalledOnce()
})
