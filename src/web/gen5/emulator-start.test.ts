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

// Scene: Firefox blocks the storage of other sites, and the page stands in Showdown's battle room.
it('starts without a storage where the browser refuses it, and EmulatorJS finds none', async () => {
  const store = memory()
  store.getItem = () => {
    throw new Error('storage refused')
  }
  const { failed, page, scripts } = await begun(false, undefined, { store })
  expect(failed).not.toHaveBeenCalled()
  expect(scripts).toHaveLength(1)
  expect(page).toHaveProperty('localStorage', undefined)
})

// Scene: the page breaks between the core and the loader.
it('says a throw after the core arrived, and leaves no rejection', async () => {
  const store = memory({ shader: 'sabr' })
  store.getItem = () => 'no settings'
  store.removeItem = () => {
    throw new Error('something broke')
  }
  const { failed, scripts } = await begun(false, undefined, { store })
  expect(failed).toHaveBeenCalledWith('The page stopped before the game started: something broke')
  expect(scripts).toEqual([])
})
