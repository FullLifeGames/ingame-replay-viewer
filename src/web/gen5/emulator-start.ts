// EmulatorJS's start on the picked dump, and the pause of a game that live play stopped following
// (#185). The dump stays in the browser as a Blob URL, and EmulatorJS's databases are off.
import { emulatorOptions, type PageSettings } from '../../gen5/pacing.ts'
import { CONTENT_NAME } from '../../gen5/save-file.ts'
import { emulatorPaths } from '../../gen5/unpacker.ts'
import { lockSaveButtons } from './save-load.ts'

const DATA_PATH = '/emulatorjs/data/'

export interface EmulatorStart {
  start: (file: File) => void
  /** Pauses the game's main loop: at once, or as soon as a game that still loads starts. */
  halt: () => void
}

/** `started` runs once EmulatorJS reports that the game started. */
export function emulatorStart(settings: PageSettings, started: () => void): EmulatorStart {
  let running = false
  let halted = false
  const pause = () => {
    if (running && halted) window.EJS_emulator?.pause()
  }
  return {
    start: (file) => {
      window.EJS_player = '#game'
      window.EJS_core = 'melonds'
      window.EJS_pathtodata = DATA_PATH
      window.EJS_paths = emulatorPaths()
      window.EJS_gameUrl = URL.createObjectURL(file)
      window.EJS_gameName = CONTENT_NAME
      window.EJS_startOnLoaded = true
      window.EJS_disableDatabases = true
      lockSaveButtons(window)
      window.EJS_threads = settings.threads
      window.EJS_defaultOptions = emulatorOptions(settings)
      window.EJS_onGameStart = () => {
        running = true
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
