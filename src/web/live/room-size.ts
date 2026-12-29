// The size of the frame in Showdown's battle room (#268), for both games. The page says the
// player's choice, larger unless the browser keeps another, and the add-on answers what became of
// it (room-port.ts). The button offers the other size. It stays away until the add-on answered, as
// with an older one, where the frame cannot grow, and in full screen. While the frame stands larger
// the game fits its picture by that frame's rule (../addon/room-fit.ts).
import type { Port } from '../addon/port-store.ts'
import { element } from '../practice/elements.ts'
import { isFullScreen } from './room-full.ts'
import { viewMemory } from './room-memory.ts'
import { type GrowthWord, sayWord, type SizeWord } from './room-port.ts'

export interface RoomSize {
  /** The add-on answered. */
  readonly heard: (word: GrowthWord) => void
  /** The port is there: the choice goes now, and again after each press. */
  readonly connect: (port: Pick<Port, 'postMessage'>) => void
  /** The frame stands larger now. */
  readonly grown: () => boolean
}

/** Wires the button; `giveKeys` gives the keys to the game. */
export function roomSize(giveKeys: () => void): RoomSize {
  const button = element('the size in the battle room', 'room-size', HTMLButtonElement)
  const memory = viewMemory(() => localStorage)
  let choice: SizeWord = memory.read().size ?? 'larger'
  let answer: GrowthWord | undefined
  let port: Pick<Port, 'postMessage'> | undefined
  let was = false
  const say = () => {
    if (port) sayWord(port, choice)
  }
  const grown = () => answer === 'grown' && !isFullScreen()
  /** Shows the button, and has the game fit anew where its rule changed. */
  const look = () => {
    button.hidden = answer === undefined || answer === 'fixed' || isFullScreen()
    button.textContent = answer === 'grown' ? 'Smaller' : 'Larger'
    if (grown() === was) return
    was = grown()
    window.dispatchEvent(new Event('resize'))
  }
  // At "grows" the choice may be "larger" already, after a scroll: the press says it anew.
  button.addEventListener('click', () => {
    choice = answer === 'grown' ? 'smaller' : 'larger'
    memory.write({ size: choice })
    say()
    giveKeys()
  })
  document.addEventListener('fullscreenchange', look)
  return {
    heard: (word) => {
      answer = word
      look()
    },
    connect: (to) => {
      port = to
      say()
    },
    grown,
  }
}
