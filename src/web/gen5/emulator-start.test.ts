// The pause of a game that live play stopped following (#185): the order of `halt` and the start
// that EmulatorJS reports.
import { afterEach, describe, expect, it, vi } from 'vitest'

import { emulatorStart } from './emulator-start'

afterEach(() => {
  vi.unstubAllGlobals()
})

/** An emulator under way on a stubbed page: `gameStarted` is EmulatorJS's report. */
function starting(live = false) {
  const pause = vi.fn<(dontUpdate?: boolean) => void>()
  const close = vi.fn<() => void>()
  const heard: string[] = []
  const canvas = { addEventListener: (type: string) => heard.push(type) }
  const page: Record<string, unknown> = {
    EJS_emulator: { pause, canvas, menu: { close } },
  }
  const opener = { hidden: true }
  vi.stubGlobal('window', page)
  vi.stubGlobal('document', {
    createElement: () => ({}),
    body: { append: () => undefined },
    querySelector: () => opener,
  })
  const started = vi.fn<() => void>()
  const emulator = emulatorStart({ threads: false, vsync: false }, started, live)
  emulator.start(new File([], 'game'))
  const gameStarted = () => {
    ;(page.EJS_onGameStart as () => void)()
  }
  return { emulator, pause, started, gameStarted, page, heard, close, opener }
}

describe('emulatorStart', () => {
  // Scene: the page stops following the battle while Black 2 still loads.
  it('pauses a game halted before its start once it starts', () => {
    const { emulator, pause, started, gameStarted } = starting()
    emulator.halt()
    expect(pause).not.toHaveBeenCalled()
    gameStarted()
    expect(started).toHaveBeenCalledOnce()
    expect(pause).toHaveBeenCalledOnce()
  })

  // Scene: the stop comes during the battle.
  it('pauses a running game at once', () => {
    const { emulator, pause, gameStarted } = starting()
    gameStarted()
    emulator.halt()
    expect(pause).toHaveBeenCalledOnce()
  })

  // Scene (D-W10-66): a paused EmulatorJS shows its Play button, which would play a stopped game.
  it('pauses without bringing the Play button back', () => {
    const { emulator, pause, gameStarted } = starting(true)
    gameStarted()
    emulator.halt()
    expect(pause).toHaveBeenCalledWith(true)
  })

  it('pauses nothing without a halt', () => {
    const { pause, gameStarted } = starting()
    gameStarted()
    expect(pause).not.toHaveBeenCalled()
  })
})

describe('EmulatorJS in live play', () => {
  // Scene: a click on the lower screen; the bar stays away and pause and states are not offered.
  it('keeps the bar from the canvas, hides what breaks a battle and shows its own button', () => {
    const { page, gameStarted, heard, close, opener } = starting(true)
    expect(page.EJS_Buttons).toMatchObject({
      playPause: false,
      restart: false,
      saveState: false,
      loadState: false,
      quickSave: false,
      quickLoad: false,
      cheat: false,
      cacheManager: false,
      exitEmulation: false,
      saveSavFiles: false,
      loadSavFiles: false,
    })
    expect(page.EJS_Buttons).not.toHaveProperty('volume')
    expect(page.EJS_Buttons).not.toHaveProperty('settings')
    expect(page.EJS_Buttons).not.toHaveProperty('fullscreen')
    expect(opener.hidden).toBe(true)
    gameStarted()
    expect(heard).toEqual(['mousemove', 'click', 'contextmenu'])
    expect(close).toHaveBeenCalledOnce()
    expect(opener.hidden).toBe(false)
  })

  it('leaves a replay its bar and its Play button', () => {
    const { page, gameStarted, heard, close, opener } = starting()
    gameStarted()
    expect(page.EJS_Buttons).toEqual({ saveSavFiles: false, loadSavFiles: false })
    expect(heard).toEqual([])
    expect(close).not.toHaveBeenCalled()
    expect(opener.hidden).toBe(true)
  })
})
