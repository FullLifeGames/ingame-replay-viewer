// EmulatorJS's start on the picked dump, its controls in live play (#230), and the pause of a game
// that live play stopped following (#185). The dump stays in the browser as a Blob URL, and
// EmulatorJS's databases are off. What the battle room keeps of the file is
// ../live/room-kept.ts's (#247).
import { emulatorOptions, type PageSettings } from '../../gen5/pacing.ts'
import { CONTENT_NAME } from '../../gen5/save-file.ts'
import { emulatorPaths } from '../../gen5/unpacker.ts'
import { LIVE_HIDDEN, liveGame } from './live-pointer.ts'
import type { Emulator } from './page-hook.ts'
import { lockSaveButtons } from './save-load.ts'

const DATA_PATH = '/emulatorjs/data/'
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
  /** Pauses the game's main loop: at once, or as soon as a game that still loads starts. */
  halt: () => void
}

/** `started` runs once EmulatorJS reports that the game started. In live play (`live`) a click on
 * the game brings up no bar, and the bar offers nothing that would break the battle. */
export function emulatorStart(
  settings: PageSettings,
  started: () => void,
  live = false,
): EmulatorStart {
  let running = false
  let halted = false
  const pause = () => {
    // `true` leaves EmulatorJS's buttons as they are: its pause would bring the Play button back.
    if (running && halted) window.EJS_emulator?.pause(true)
  }
  return {
    start: (file) => {
      window.EJS_player = '#game'
      window.EJS_core = 'melonds'
      window.EJS_pathtodata = DATA_PATH
      window.EJS_paths = emulatorPaths(settings.core)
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
      loader.src = `${DATA_PATH}loader.js`
      document.body.append(loader)
    },
    halt: () => {
      halted = true
      pause()
    },
  }
}
