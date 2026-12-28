// The spike page's settings from its address (#72): which core build runs, and whether the main
// loop waits for the display. EmulatorJS 4.2.3 starts with vsync on: RetroArch's Emscripten main
// loop then runs one core frame per requestAnimationFrame (platform_emulatorjs.c, "set_vsync" and
// "platform_emscripten_set_main_loop_interval"). With vsync off it runs on setImmediate instead,
// and a core slower than the display no longer waits for the next one. `?vsync=1` brings the
// wait back; `?threads=1` starts the thread core, and `?core=emulatorjs` the build of the core that
// EmulatorJS publishes in place of our own (#266), which also runs where the server holds none of
// ours.
import type { CoreBuilder } from './unpacker.ts'

export interface PageSettings {
  /** The thread build of the core, which needs SharedArrayBuffer. */
  threads: boolean
  /** Each core frame waits for the display's next frame. */
  vsync: boolean
  /** Whose build of the plain core runs. */
  core: CoreBuilder
}

export type PageSwitch = 'threads' | 'vsync'

const ON = '1'

export function pageSettings(query: string): PageSettings {
  const params = new URLSearchParams(query)
  return {
    threads: params.get('threads') === ON,
    vsync: params.get('vsync') === ON,
    core: params.get('core') === 'emulatorjs' ? 'emulatorjs' : 'own',
  }
}

/** The address's settings as the page can run them: the thread build needs SharedArrayBuffer,
 * which a page without a secure context does not get. */
export function runnableSettings(settings: PageSettings, secure: boolean): PageSettings {
  return secure ? settings : { ...settings, threads: false }
}

/** What the page puts in EJS_defaultOptions; EmulatorJS applies it once the game runs. melonDS
 * touches the lower screen at the pointer's point (Touch) and not by a cursor that the mouse's moves
 * push (its default, Mouse), as the menu spike's taps found (#175). The pointer stays unlocked: a
 * locked pointer moves by the mouse's moves, and a second tap misses (#177, D14). */
export function emulatorOptions(settings: PageSettings): Record<string, string> {
  const touch = { melonds_touch_mode: 'Touch', lockMouse: 'disabled' }
  return settings.vsync ? touch : { vsync: 'disabled', ...touch }
}

/** The address query with one switch turned the other way, the rest kept. */
export function switchedQuery(query: string, name: PageSwitch): string {
  const params = new URLSearchParams(query)
  if (params.get(name) === ON) params.delete(name)
  else params.set(name, ON)
  const text = params.toString()
  return text === '' ? '' : `?${text}`
}
