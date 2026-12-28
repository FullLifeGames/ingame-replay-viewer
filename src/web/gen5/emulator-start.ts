// EmulatorJS's start on the picked dump, its controls in live play (#230), and the pause of a game
// that live play stopped following (#185). The dump stays in the browser as a Blob URL, and
// EmulatorJS's databases are off, so it keeps no core either. The core is in hand before EmulatorJS
// starts (core-fetch.ts, #266). What the battle room keeps of the file is ../live/room-kept.ts's (#247).
import { emulatorOptions, type PageSettings } from '../../gen5/pacing.ts'
import { CONTENT_NAME } from '../../gen5/save-file.ts'
import { type CoreBuilder, EMULATOR_DATA, emulatorPaths } from '../../gen5/unpacker.ts'
import { fetchCore } from './core-fetch.ts'
import { LIVE_HIDDEN, liveGame } from './live-pointer.ts'
import type { Emulator } from './page-hook.ts'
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

export interface EmulatorStart {
  start: (file: File) => void
  /** Whose build of the core runs; undefined until the page has it. */
  builder: () => CoreBuilder | undefined
  /** Pauses the game's main loop: at once, or as soon as a game that still loads starts. */
  halt: () => void
}

/** What the start needs of the page. */
interface StartParts {
  /** EmulatorJS reported that the game started. */
  started: () => void
  /** The page's server gave no core, so the emulator does not start. */
  noCore: (sentence: string) => void
  /** The page's request to its own server. */
  fetcher: Parameters<typeof fetchCore>[1]
}

/** In live play (`live`) a click on the game brings up no bar, and the bar offers nothing that would
 * break the battle. */
export function emulatorStart(
  settings: PageSettings,
  { started, noCore, fetcher }: StartParts,
  live: boolean,
): EmulatorStart {
  let builder: CoreBuilder | undefined
  let running = false
  let halted = false
  const pause = () => {
    // `true` leaves EmulatorJS's buttons as they are: its pause would bring the Play button back.
    if (running && halted) window.EJS_emulator?.pause(true)
  }
  const load = (file: File, paths: Record<string, string>) => {
    window.EJS_player = '#game'
    window.EJS_core = 'melonds'
    window.EJS_pathtodata = EMULATOR_DATA
    window.EJS_paths = paths
    window.EJS_gameUrl = URL.createObjectURL(file)
    window.EJS_gameName = CONTENT_NAME
    window.EJS_startOnLoaded = true
    window.EJS_noAutoFocus = true
    window.EJS_disableDatabases = true
    lockSaveButtons(window, live ? LIVE_HIDDEN : {})
    window.EJS_threads = settings.threads
    window.EJS_defaultOptions = emulatorOptions(settings)
    window.EJS_onGameStart = () => {
      running = true
      focusAtStart(window.EJS_emulator)
      if (live) {
        liveGame(window.EJS_emulator, document.querySelector<HTMLButtonElement>('#emulator-menu'))
      }
      started()
      pause()
    }
    const loader = document.createElement('script')
    loader.src = `${EMULATOR_DATA}loader.js`
    document.body.append(loader)
  }
  const begin = async (file: File) => {
    const core = await fetchCore(settings, fetcher)
    if ('problem' in core) {
      noCore(core.problem)
      return
    }
    builder = core.builder
    load(file, emulatorPaths(core))
  }
  return {
    start: (file) => void begin(file),
    builder: () => builder,
    halt: () => {
      halted = true
      pause()
    },
  }
}
