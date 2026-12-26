// What reaches Black 2 in Showdown's battle room (#257). While the top screen shows alone, the
// game's menu lies on the screen that does not show, so no gamepad may reach it; keys and taps stop
// at the `inert` place of the game (../live/room-views.ts). While the page presses keys of its own,
// such as to close the battle's first menu, a press of the player would send the game elsewhere, so
// none reaches it, on a pad or in the page. The page's own keys go to the game manager and pass
// neither.
//
// EmulatorJS reads the pads on a timer, with no focus asked, through its handler's `getGamepads`.
import type { LiveProgress } from '../../gen5/hook.ts'

/** The buttons a gamepad has, as EmulatorJS numbers them for the game. */
const BUTTONS = 16

/** The events that bring a key or a tap to the game. */
const PRESSES = ['keydown', 'mousedown', 'pointerdown', 'touchstart'] as const

interface Pads {
  getGamepads(): ArrayLike<unknown>
}

/** What this module touches of EmulatorJS. */
export interface InputGame {
  gamepad?: Pads
  gameManager?: { simulateInput(player: number, button: number, value: number): void }
}

export interface InputParts {
  readonly emulator: () => InputGame | undefined
  /** The game's menu does not show. */
  readonly hidden: () => boolean
  readonly progress: () => Pick<LiveProgress, 'phase' | 'pressing'> | undefined
  /** The game's place in the page. */
  readonly place: Pick<Node, 'contains'>
  readonly window: Pick<EventTarget, 'addEventListener'>
}

/** Shuts the game off where it must; `look` wraps the pads once the emulator has them, and lets go
 * of a held button. */
export function roomInput({ emulator, hidden, progress, place, window }: InputParts) {
  const pressing = () => progress()?.pressing === true
  const shut = () => hidden() || pressing()
  let wrapped: Pads | undefined
  let released = false
  const stop = (event: Event) => {
    if (!pressing() || !place.contains(event.target as Node)) return
    event.stopPropagation()
    event.preventDefault()
  }
  let listening = false
  /** At the first look: before the emulator's own listeners, which sit on the game's place and its
   * canvas. */
  const listen = () => {
    if (listening) return
    listening = true
    for (const type of PRESSES) window.addEventListener(type, stop, { capture: true })
  }

  const wrap = (pads: Pads) => {
    const own = pads.getGamepads.bind(pads)
    pads.getGamepads = () => (shut() ? [] : own())
    wrapped = pads
  }
  /** A button the player held as the pads went stays down in the game. At the game's menu no key
   * of the page is down, so a release of every button takes nothing back that the page pressed. */
  const release = (game: InputGame) => {
    if (!shut()) released = false
    if (!shut() || released || progress()?.phase !== 'menu' || !game.gameManager) return
    for (let button = 0; button < BUTTONS; button += 1) game.gameManager.simulateInput(0, button, 0)
    released = true
  }
  return {
    look: (): void => {
      listen()
      const game = emulator()
      if (game === undefined) return
      if (game.gamepad && game.gamepad !== wrapped) wrap(game.gamepad)
      release(game)
    },
  }
}
