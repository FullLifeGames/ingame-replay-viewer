// The core that EmulatorJS picks for itself (#266), read from the pinned emulator.js: whatever the
// browser can do, its menu saved and the core's report says, it asks for the one core the page has
// fetched, so none of its requests for a core leaves the page's own server. CI fetches the site
// before the check; on a machine without it the spec skips.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createContext, Script } from 'node:vm'

import { describe, expect, it } from 'vitest'

import { coresFor } from '../src/gen5/unpacker.ts'
import { hideStore, oneCore, SAVED_SETTINGS, settleCore } from '../src/web/gen5/one-core.ts'
import { CONTENT_NAME } from '../src/gen5/save-file.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const FILE = join(GEN5_PATHS.site, 'data/src/emulator.js')
const present = existsSync(FILE)

interface State {
  webgl2: boolean
  threads: boolean
  /** The page has SharedArrayBuffer. */
  shared: boolean
  saved: Record<string, string> | undefined
  report: boolean
  /** The browser throws where a script reads its storage. */
  refused?: boolean
  /** Its storage takes no more text. */
  full?: boolean
}

const yesNo = [true, false]
const SAVED = [
  undefined,
  { shader: 'sabr' },
  { webgl2Enabled: 'disabled' },
  { ejs_threads: 'enabled' },
  { ejs_threads: 'disabled' },
  { retroarch_core: 'desmume' },
]
const STATES: State[] = yesNo.flatMap((webgl2) =>
  SAVED.flatMap((saved) =>
    yesNo.flatMap((report) => [
      { webgl2, saved, report, threads: false, shared: true },
      { webgl2, saved, report, threads: false, shared: false },
      { webgl2, saved, report, threads: true, shared: true },
      { webgl2, saved, report, threads: false, shared: true, refused: true },
      { webgl2, saved, report, threads: false, shared: true, full: true },
    ]),
  ),
)

interface Picking {
  preGetSetting(name: string): string | null | undefined
  downloadGameCore(): void
}

/** The browser's storage in `state`. */
function storageOf(state: State) {
  const kept = new Map<string, string>()
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  }
  if (state.saved) storage.setItem(SAVED_SETTINGS, JSON.stringify({ settings: state.saved }))
  if (state.full === true) {
    storage.setItem = () => {
      throw new Error('QuotaExceededError')
    }
  }
  return storage
}

/** What EmulatorJS asks for on its way to the core in `state`, every core refused. `settled` is
 * the page's part, which one scene leaves out. */
async function asked(state: State, settled = true): Promise<string[]> {
  const localStorage = storageOf(state)
  const { kind } = coresFor({ ...state, core: 'own' })
  const window = {
    get localStorage() {
      if (state.refused === true) throw new Error('SecurityError')
      return localStorage
    },
    SharedArrayBuffer: state.shared ? () => undefined : undefined,
  }
  if (settled && !settleCore(() => window.localStorage, kind)) hideStore(window)
  const quiet = { log: () => undefined, warn: () => undefined, error: () => undefined }
  const source = `${readFileSync(FILE, 'utf8')}\n;EmulatorJS`
  const context = createContext({ window, localStorage, console: quiet })
  const { prototype } = new Script(source).runInContext(context) as { prototype: object }
  const paths: string[] = []
  const report = { buildStart: 'then', options: { defaultWebGL2: true } }
  let ended: () => void = () => undefined
  const end = new Promise<void>((resolve) => (ended = resolve))
  const player = Object.assign(Object.create(prototype) as Picking, {
    config: {
      system: 'melonds',
      gameName: CONTENT_NAME,
      threads: state.threads,
      defaultOptions: settled ? oneCore(kind) : {},
    },
    ejs_version: '4.2.3',
    textElem: {},
    supportsWebgl2: state.webgl2,
    webgl2Enabled: null as boolean | null,
    storage: { core: { get: () => Promise.resolve(null) } },
    localization: (text: string) => text,
    startGameError: () => {
      ended()
    },
    downloadFile: (path: string) => {
      paths.push(path)
      return Promise.resolve(path.endsWith('.json') && state.report ? { data: report } : -1)
    },
  })
  // As the constructor does it, which needs a page.
  const setting = player.preGetSetting('webgl2Enabled')
  if (setting === 'disabled' || !state.webgl2) player.webgl2Enabled = false
  else if (setting === 'enabled') player.webgl2Enabled = true
  player.downloadGameCore()
  await end
  return paths
}

it.runIf(process.env.CI !== undefined)('has the site under CI', () => {
  expect(present).toBe(true)
})

describe.runIf(present)("the core that EmulatorJS's own code asks for", () => {
  it('is the one the page has fetched, in every state', async () => {
    for (const state of STATES) {
      const { file } = coresFor({ ...state, core: 'own' })
      const [report, core] = await asked(state)
      expect(report, JSON.stringify(state)).toBe('cores/reports/melonds.json')
      expect(core, JSON.stringify(state)).toBe(`cores/${file}`)
    }
  })

  // Without the page's settings the menu and the report choose, and a refused core goes to the CDN.
  it('would be another without the settings the page leaves it', async () => {
    const plain: State = {
      webgl2: true,
      threads: false,
      shared: true,
      saved: undefined,
      report: true,
    }
    expect((await asked({ ...plain, report: false }, false))[1]).toBe(
      'cores/melonds-legacy-wasm.data',
    )
    const off = await asked({ ...plain, saved: { webgl2Enabled: 'disabled' } }, false)
    expect(off[1]).toBe('cores/melonds-legacy-wasm.data')
    expect(off[2]).toMatch(/^https:\/\/cdn\.emulatorjs\.org\//)
    const on = await asked({ ...plain, saved: { ejs_threads: 'enabled' } }, false)
    expect(on[1]).toBe('cores/melonds-thread-wasm.data')
  })
})
