// The pause of a game that live play stopped following (#185): the order of `halt` and the start
// that EmulatorJS reports.
import { afterEach, describe, expect, it, vi } from 'vitest'

import { emulatorStart } from './emulator-start'

afterEach(() => {
  vi.unstubAllGlobals()
})

/** An emulator under way on a stubbed page: `gameStarted` is EmulatorJS's report. */
function starting() {
  const pause = vi.fn<() => void>()
  const page: Record<string, unknown> = { EJS_emulator: { pause } }
  vi.stubGlobal('window', page)
  vi.stubGlobal('document', { createElement: () => ({}), body: { append: () => undefined } })
  const started = vi.fn<() => void>()
  const emulator = emulatorStart({ threads: false, vsync: false }, started)
  emulator.start(new File([], 'game'))
  const gameStarted = () => {
    ;(page.EJS_onGameStart as () => void)()
  }
  return { emulator, pause, started, gameStarted }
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

  it('pauses nothing without a halt', () => {
    const { pause, gameStarted } = starting()
    gameStarted()
    expect(pause).not.toHaveBeenCalled()
  })
})
