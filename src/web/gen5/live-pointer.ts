// EmulatorJS's own controls in live play (#230). A move or a click on the player shows its control
// bar, which on our narrow player lies over the lower screen, where the next click can pause the
// game; a right click opens a menu of its own. The core listens on the canvas and EmulatorJS on the
// canvas's parents, so the canvas keeps those events from them and the game still gets each press.
// The page's own button opens the bar, for sound and full screen.

/** The buttons of EmulatorJS that live play hides: each breaks the battle's timing, takes the game
 * back or ends it. */
export const LIVE_HIDDEN = {
  playPause: false,
  restart: false,
  saveState: false,
  loadState: false,
  quickSave: false,
  quickLoad: false,
  cheat: false,
  cacheManager: false,
  exitEmulation: false,
} as const

/** The part of the game's canvas that live play listens on. */
export interface PointerTarget {
  addEventListener(type: string, listener: (event: Event) => void): void
}

/** The part of EmulatorJS that live play touches. */
export interface LiveEmulator {
  canvas?: PointerTarget
  menu?: { open(): void; close(): void }
  elements?: { parent: { focus(): void } }
}

/** The page's button for the bar, as far as live play sets it. */
export interface BarOpener {
  /** The browser's own type takes a word too. */
  hidden: boolean | string
  onclick: ((event: PointerEvent) => void) | null
}

/** Keeps a move, a click and a right click on the canvas from everything around it. `mousedown`
 * goes on: EmulatorJS takes the keys' focus with it. */
export function keepBarAway(canvas: PointerTarget): void {
  const keep = (event: Event) => {
    event.stopPropagation()
  }
  canvas.addEventListener('mousemove', keep)
  canvas.addEventListener('click', keep)
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault()
    keep(event)
  })
}

/** Takes over EmulatorJS's controls once a live game started: the bar it opens then is closed, and
 * `opener` comes into sight and opens it. */
export function liveGame(emulator: LiveEmulator | undefined, opener: BarOpener | null): void {
  if (emulator?.canvas) keepBarAway(emulator.canvas)
  emulator?.menu?.close()
  if (opener === null) return
  opener.hidden = false
  opener.onclick = () => {
    emulator?.menu?.open()
    emulator?.elements?.parent.focus()
  }
}
