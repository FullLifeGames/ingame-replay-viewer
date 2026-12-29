// EmulatorJS's start on the picked dump, its controls in live play (#230), and the pause of a game
// that live play stopped following (#185). The dump stays in the browser as a Blob URL, and
// EmulatorJS's databases are off, so it keeps no core either. The core is in hand before EmulatorJS
// starts (core-fetch.ts, #266), and EmulatorJS has no other to ask for (one-core.ts). What the
// battle room keeps of the file is ../live/room-kept.ts's (#247).
import { emulatorOptions, type PageSettings } from '../../gen5/pacing.ts'
import { CONTENT_NAME } from '../../gen5/save-file.ts'
import { EMULATOR_DATA, emulatorPaths, type RunningCore } from '../../gen5/unpacker.ts'
import { type FetchedCore, fetchCore } from './core-fetch.ts'
import { LIVE_HIDDEN, liveGame } from './live-pointer.ts'
import { CORE_SETTINGS, hideStore, oneCore, settleCore, type SettingsStore } from './one-core.ts'
import type { Emulator, GameManager } from './page-hook.ts'
import { pickFailedLine } from './pick-guard.ts'
import { lockSaveButtons } from './save-load.ts'

/** The elements whose text the visitor types: the page's fields. A picker or a button that holds
 * the focus after a press is none. */
const TYPED = 'input[type="number"], input[type="text"], textarea'

/**
 * EmulatorJS would focus its box at the start and take the focus out of a field. So it starts with
 * `noAutoFocus` set; here the game takes the focus unless a field holds it, and EmulatorJS gets its
 * own focusing back, for a click or a tap into the game and for full screen. In a frame that does not
 * hold the focus, the start leaves it with the page around it, whose chat the player may type in.
 */
function focusAtStart(emulator: Emulator | undefined): void {
  if (emulator?.config) emulator.config.noAutoFocus = false
  if (window.top !== window.self && !document.hasFocus()) return
  if (document.activeElement?.matches(TYPED) !== true) emulator?.elements?.parent.focus()
}

/** Hands `heard` the game's manager, which EmulatorJS has once its game started. */
function withManager(heard: (manager: GameManager) => void): void {
  const game = window.EJS_emulator?.gameManager
  if (game) heard(game)
}

/** EmulatorJS's own start, which reads the settings on the window. */
function runLoader(): void {
  const loader = document.createElement('script')
  loader.src = `${EMULATOR_DATA}loader.js`
  document.body.append(loader)
}

export interface EmulatorStart {
  start: (file: File) => void
  /** The core that EmulatorJS starts with; undefined until the page has it. */
  core: () => RunningCore | undefined
  /** Pauses the game's main loop: at once, or as soon as a game that still loads starts. */
  halt: () => void
}

/** What the start needs of the page. */
interface StartParts {
  /** EmulatorJS reported that the game started. */
  started: () => void
  /** Hears each pause of the game that `manager` runs, for the speed meter (#266). */
  watchPauses: (manager: GameManager) => void
  /** The emulator does not start: the page's server gave no core, or the page broke. */
  failed: (sentence: string) => void
  /** The page's request to its own server. */
  fetcher: Parameters<typeof fetchCore>[1]
  /** Whether the browser draws with WebGL 2, as EmulatorJS asks it. */
  webgl2: () => boolean
  /** The browser's localStorage, a function since reading it may throw. */
  store: () => SettingsStore
}

/** In live play (`live`) a click on the game brings up no bar, and the bar offers nothing that
 * would break the battle. */
export function emulatorStart(
  settings: PageSettings,
  { started, watchPauses, failed, fetcher, webgl2, store }: StartParts,
  live: boolean,
): EmulatorStart {
  let got: RunningCore | undefined
  let running = false
  let halted = false
  const pause = () => {
    // `true` leaves EmulatorJS's buttons as they are: its pause would bring the Play button back.
    if (running && halted) window.EJS_emulator?.pause(true)
  }
  const load = (file: File, core: FetchedCore) => {
    if (!settleCore(store, core.kind)) hideStore(window)
    window.EJS_player = '#game'
    window.EJS_core = 'melonds'
    window.EJS_pathtodata = EMULATOR_DATA
    window.EJS_paths = emulatorPaths(core)
    window.EJS_gameUrl = URL.createObjectURL(file)
    window.EJS_gameName = CONTENT_NAME
    window.EJS_startOnLoaded = true
    window.EJS_noAutoFocus = true
    window.EJS_disableDatabases = true
    lockSaveButtons(window, live ? LIVE_HIDDEN : {})
    window.EJS_threads = settings.threads
    window.EJS_defaultOptions = { ...emulatorOptions(settings), ...oneCore(core.kind) }
    window.EJS_hideSettings = CORE_SETTINGS
    window.EJS_onGameStart = () => {
      running = true
      focusAtStart(window.EJS_emulator)
      if (live) {
        liveGame(window.EJS_emulator, document.querySelector<HTMLButtonElement>('#emulator-menu'))
      }
      withManager(watchPauses)
      started()
      pause()
    }
    runLoader()
  }
  const begin = async (file: File) => {
    try {
      const core = await fetchCore({ ...settings, webgl2: webgl2() }, fetcher)
      if ('problem' in core) {
        failed(core.problem)
        return
      }
      load(file, core)
      got = core
    } catch (error) {
      failed(pickFailedLine(error))
    }
  }
  return {
    start: (file) => void begin(file),
    core: () => got,
    halt: () => {
      halted = true
      pause()
    },
  }
}
