// The pause of a game that live play stopped following (#185): the order of `halt` and the start
// that EmulatorJS reports.
import { afterEach, describe, expect, it, vi } from 'vitest'

import { NO_CORE } from './core-fetch'
import { emulatorStart } from './emulator-start'
import { CORE_SETTINGS, SAVED_SETTINGS } from './one-core'

afterEach(() => {
  vi.unstubAllGlobals()
})

interface Answer {
  ok: boolean
  blob: () => Promise<Blob>
}
const core = (ok: boolean): Answer => ({ ok, blob: () => Promise.resolve(new Blob(['core'])) })

type Store = ReturnType<typeof memory>

/** The browser's storage, with EmulatorJS's `settings` of an earlier visit in it. */
function memory(settings?: Record<string, string>) {
  const kept = new Map<string, string>()
  if (settings) kept.set(SAVED_SETTINGS, JSON.stringify({ settings, cheats: [] }))
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  }
}

/** An emulator under way on a stubbed page: `gameStarted` is EmulatorJS's report. The page's server
 * answers each path of a core by `answers`. */
function starting(
  live = false,
  answers: (path: string) => Answer | Promise<Answer> = () => core(true),
  { webgl2 = true, store = memory() }: { webgl2?: boolean; store?: Store } = {},
) {
  const pause = vi.fn<(dontUpdate?: boolean) => void>()
  const close = vi.fn<() => void>()
  const heard: string[] = []
  const canvas = { addEventListener: (type: string) => heard.push(type) }
  const gameManager = { toggleMainLoop: () => undefined }
  const page: Record<string, unknown> = {
    EJS_emulator: { pause, canvas, menu: { close }, gameManager },
  }
  const opener = { hidden: true }
  const scripts: unknown[] = []
  vi.stubGlobal('window', page)
  vi.stubGlobal('document', {
    createElement: () => ({}),
    body: { append: (script: unknown) => scripts.push(script) },
    querySelector: () => opener,
  })
  const started = vi.fn<() => void>()
  const failed = vi.fn<(sentence: string) => void>()
  const settings = { threads: false, vsync: false, core: 'own' } as const
  const fetcher = async (path: string) => answers(path)
  const watchPauses = vi.fn<(manager: unknown) => void>()
  const parts = { started, watchPauses, failed, fetcher, webgl2: () => webgl2, store: () => store }
  const emulator = emulatorStart(settings, parts, live)
  emulator.start(new File([], 'game'))
  const settled = () =>
    vi.waitFor(() => {
      expect(scripts.length + failed.mock.calls.length).toBe(1)
    })
  const gameStarted = () => {
    ;(page.EJS_onGameStart as () => void)()
  }
  const parted = { emulator, pause, started, failed, scripts, gameStarted, page }
  const paused = { watchPauses, gameManager }
  return { ...parted, ...paused, heard, close, opener, settled }
}

/** The same, with EmulatorJS's loader on the page or the start given up. */
async function begun(...given: Parameters<typeof starting>) {
  const made = starting(...given)
  await made.settled()
  return made
}

// Scene (#266): EmulatorJS goes to its CDN for a core its own request does not get, so it starts
// with the core in hand or not at all.
describe('the core the emulator starts with', () => {
  it('is our own build, handed over as a Blob URL', async () => {
    const { emulator, page } = await begun()
    expect(page.EJS_paths).toEqual({
      'extract7z.js': '/extract7z.js',
      'melonds-wasm.data': expect.stringMatching(/^blob:/) as unknown,
    })
    expect(emulator.core()).toMatchObject({ kind: 'plain', builder: 'own' })
  })

  it('is the published one of the same server where ours is absent, and it says so', async () => {
    const { emulator, page } = await begun(false, (path) => core(!path.startsWith('/gen5-core/')))
    expect(page.EJS_paths).toHaveProperty(['melonds-wasm.data'], expect.stringMatching(/^blob:/))
    expect(emulator.core()).toMatchObject({ kind: 'plain', builder: 'emulatorjs' })
  })

  it('is none where the server gives neither: it says so and starts no emulator', async () => {
    const { emulator, failed, scripts } = await begun(false, () => core(false))
    expect(failed).toHaveBeenCalledWith(NO_CORE)
    expect(scripts).toEqual([])
    expect(emulator.core()).toBeUndefined()
  })

  it('is not named before it arrived', () => {
    const { emulator } = starting(false, () => new Promise(() => undefined))
    expect(emulator.core()).toBeUndefined()
  })

  it('is the legacy one in a browser without WebGL 2', async () => {
    const { emulator, page } = await begun(false, undefined, { webgl2: false })
    expect(page.EJS_paths).toHaveProperty(['melonds-legacy-wasm.data'])
    expect(emulator.core()).toMatchObject({ kind: 'legacy', builder: 'emulatorjs' })
  })

  // Scene: an earlier visit turned WebGL2 off and threads on in EmulatorJS's menu.
  it('is the one EmulatorJS asks for, whatever its menu saved', async () => {
    const store = memory({ webgl2Enabled: 'disabled', ejs_threads: 'enabled', shader: 'sabr' })
    const { page } = await begun(false, undefined, { store })
    const one = { retroarch_core: 'melonds', ejs_threads: 'disabled', webgl2Enabled: 'enabled' }
    const saved = JSON.parse(store.getItem(SAVED_SETTINGS) ?? '') as { settings: unknown }
    expect(saved.settings).toEqual({ ...one, shader: 'sabr' })
    expect(page.EJS_defaultOptions).toMatchObject(one)
    expect(page.EJS_hideSettings).toEqual(CORE_SETTINGS)
  })
})

// Scene: the browser refuses its storage, or the page breaks between the core and the loader.
it('says a throw after the core arrived, and leaves no rejection', async () => {
  const store = memory()
  store.getItem = () => {
    throw new Error('storage refused')
  }
  const { failed, scripts } = await begun(false, undefined, { store })
  expect(failed).toHaveBeenCalledWith('The page stopped before the game started: storage refused')
  expect(scripts).toEqual([])
})

describe('emulatorStart', () => {
  // Scene: the page stops following the battle while Black 2 still loads.
  it('pauses a game halted before its start once it starts', async () => {
    const { emulator, pause, started, gameStarted } = await begun()
    emulator.halt()
    expect(pause).not.toHaveBeenCalled()
    gameStarted()
    expect(started).toHaveBeenCalledOnce()
    expect(pause).toHaveBeenCalledOnce()
  })

  // Scene: a pause of the game is no slow frame, so the speed meter hears each one (#266).
  it('has the meter hear the pauses of the game that starts', async () => {
    const { gameStarted, watchPauses, gameManager } = await begun()
    expect(watchPauses).not.toHaveBeenCalled()
    gameStarted()
    expect(watchPauses).toHaveBeenCalledExactlyOnceWith(gameManager)
  })

  // Scene: the stop comes while the page still fetches the core.
  it('pauses a game halted before its core arrived', async () => {
    let arrive: (answer: Answer) => void = () => undefined
    const made = starting(true, () => new Promise((resolve) => (arrive = resolve)))
    made.emulator.halt()
    expect(made.scripts).toEqual([])
    arrive(core(true))
    await made.settled()
    made.gameStarted()
    expect(made.pause).toHaveBeenCalledExactlyOnceWith(true)
  })

  // Scene: the stop comes during the battle.
  it('pauses a running game at once', async () => {
    const { emulator, pause, gameStarted } = await begun()
    gameStarted()
    emulator.halt()
    expect(pause).toHaveBeenCalledOnce()
  })

  // Scene (D-W10-66): a paused EmulatorJS shows its Play button, which would play a stopped game.
  it('pauses without bringing the Play button back', async () => {
    const { emulator, pause, gameStarted } = await begun(true)
    gameStarted()
    emulator.halt()
    expect(pause).toHaveBeenCalledWith(true)
  })

  it('pauses nothing without a halt', async () => {
    const { pause, gameStarted } = await begun()
    gameStarted()
    expect(pause).not.toHaveBeenCalled()
  })
})

describe('EmulatorJS in live play', () => {
  // Scene: a click on the lower screen; the bar stays away and pause and states are not offered.
  it('keeps the bar away, hides what breaks a battle and shows its own button', async () => {
    const { page, gameStarted, heard, close, opener } = await begun(true)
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

  it('leaves a replay its bar and its Play button', async () => {
    const { page, gameStarted, heard, close, opener } = await begun()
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
  async function startWith(tag: string | undefined) {
    const { page, gameStarted } = await begun()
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

  it('takes the start away from EmulatorJS', async () => {
    expect((await begun()).page.EJS_noAutoFocus).toBe(true)
  })

  it.each(['input[type="number"]', 'input[type="text"]', 'textarea'])(
    'stays in a field that the visitor types into: %s',
    async (tag) => {
      const { focus, config } = await startWith(tag)
      expect(focus).not.toHaveBeenCalled()
      // A click into the game gives the game its focus.
      expect(config.noAutoFocus).toBe(false)
    },
  )

  // Scene: the dump's picker holds the focus after the pick.
  it.each([undefined, 'input[type="file"]', 'button', 'select'])(
    'goes to the game from %s',
    async (tag) => {
      const { focus, config } = await startWith(tag)
      expect(focus).toHaveBeenCalledOnce()
      expect(config.noAutoFocus).toBe(false)
    },
  )

  // Scene: the page stands in Showdown's battle room, and the player types in the chat while Black 2
  // loads (#247).
  it.each([
    ['stays outside a frame that does not hold it', false, 0],
    ['goes to the game in a frame that holds it', true, 1],
  ])('%s', async (_, held, focused) => {
    const { page, gameStarted } = await begun(true)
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
