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
  const emulator = emulatorStart({ threads: false, vsync: false, core: 'own' }, started, live)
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

// EmulatorJS focuses its box at the start, on a click into the game and on a change of full screen,
// each unless its config's noAutoFocus is set.
describe("the focus at the game's start", () => {
  /** The game starts while `focused` holds the focus, an element that matches `tag`. */
  function startWith(tag: string | undefined) {
    const { page, gameStarted } = starting()
    const focus = vi.fn<() => void>()
    const config = { noAutoFocus: page.EJS_noAutoFocus }
    Object.assign(page.EJS_emulator as object, { config, elements: { parent: { focus } } })
    const matches = (selector: string) => selector.split(', ').includes(tag ?? '')
    vi.stubGlobal('document', {
      activeElement: tag === undefined ? null : { matches },
      querySelector: () => null,
    })
    gameStarted()
    return { focus, config }
  }

  it('takes the start away from EmulatorJS', () => {
    expect(starting().page.EJS_noAutoFocus).toBe(true)
  })

  it.each(['input[type="number"]', 'input[type="text"]', 'textarea'])(
    'stays in a field that the visitor types into: %s',
    (tag) => {
      const { focus, config } = startWith(tag)
      expect(focus).not.toHaveBeenCalled()
      // A click into the game gives the game its focus.
      expect(config.noAutoFocus).toBe(false)
    },
  )

  // Scene: the dump's picker holds the focus after the pick.
  it.each([undefined, 'input[type="file"]', 'button', 'select'])(
    'goes to the game from %s',
    (tag) => {
      const { focus, config } = startWith(tag)
      expect(focus).toHaveBeenCalledOnce()
      expect(config.noAutoFocus).toBe(false)
    },
  )

  // Scene: the page stands in Showdown's battle room, and the player types in the chat while Black 2
  // loads (#247).
  it.each([
    ['stays outside a frame that does not hold it', false, 0],
    ['goes to the game in a frame that holds it', true, 1],
  ])('%s', (_, held, focused) => {
    const { page, gameStarted } = starting(true)
    const focus = vi.fn<() => void>()
    const config = { noAutoFocus: page.EJS_noAutoFocus }
    Object.assign(page.EJS_emulator as object, { config, elements: { parent: { focus } } })
    Object.assign(page, { self: page, top: {} })
    vi.stubGlobal('document', {
      activeElement: null,
      hasFocus: () => held,
      querySelector: () => null,
    })
    gameStarted()
    expect(focus).toHaveBeenCalledTimes(focused)
    expect(config.noAutoFocus).toBe(false)
  })
})
