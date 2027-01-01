// What reaches Black 2 in Showdown's battle room (#257, #260). While the game's menu is out of
// sight, because the top screen shows alone or the whole frame is away, no gamepad may reach it;
// keys and taps stop at the `inert` place of the game (../live/room-views.ts). While the page
// presses keys of its own, as the direct entry does, a press of the player would
// send the game elsewhere, so none reaches it, on a pad or in the page. The same goes for the
// picture walk, whose cover hides the open menu (#273). The page's own keys go to the game manager
// and pass neither.
//
// EmulatorJS reads the pads on a timer, with no focus asked, through its handler's `getGamepads`,
// and sends a button's release as it sees the button up. So a shut pad stays in its place with
// nothing pressed and its sticks at rest: a button held as it shut is let go. A pad that left the
// list would keep that button down in the game.
import type { LiveProgress } from '../../gen5/hook.ts'

/** The events that bring a key or a tap to the game. */
const PRESSES = ['keydown', 'mousedown', 'pointerdown', 'touchstart'] as const

interface Pads {
  getGamepads(): ArrayLike<unknown>
}

/** What a shut pad keeps of the browser's `Gamepad`. */
interface Pad {
  readonly id: string
  readonly index: number
  readonly connected: boolean
  readonly mapping: string
  readonly buttons: ArrayLike<unknown>
  readonly axes: ArrayLike<number>
}

/** `pad` with nothing pressed and its sticks at rest; an empty place of the list stays one. */
function atRest(pad: unknown): unknown {
  if (!pad) return pad
  const { id, index, connected, mapping, buttons, axes } = pad as Pad
  return {
    id,
    index,
    connected,
    mapping,
    buttons: Array.from(buttons, () => ({ pressed: false, touched: false, value: 0 })),
    axes: Array.from(axes, () => 0),
  }
}

/** What this module touches of EmulatorJS. */
export interface InputGame {
  gamepad?: Pads
}

export interface InputParts {
  readonly emulator: () => InputGame | undefined
  /** The game's menu is out of sight. */
  readonly hidden: () => boolean
  readonly progress: () => Pick<LiveProgress, 'pressing' | 'pictures'> | undefined
  /** The game's place in the page. */
  readonly place: Pick<Node, 'contains'>
  readonly window: Pick<EventTarget, 'addEventListener'>
}

/** Shuts the game off where it must; `look` wraps the pads once the emulator has them. */
export function roomInput({ emulator, hidden, progress, place, window }: InputParts) {
  const busy = () => {
    const now = progress()
    return now?.pressing === true || now?.pictures === true
  }
  const shut = () => hidden() || busy()
  let wrapped: Pads | undefined
  const stop = (event: Event) => {
    if (!busy() || !place.contains(event.target as Node)) return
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
    pads.getGamepads = () => (shut() ? Array.from(own(), atRest) : own())
    wrapped = pads
  }
  return {
    look: (): void => {
      listen()
      const game = emulator()
      if (game?.gamepad && game.gamepad !== wrapped) wrap(game.gamepad)
    },
  }
}
