// The keyboard of the Emerald page (#193): the window's key events, the game frame they happen at
// and the key word of the run (protocol.ts's holdKeys). Every key lets go when the window loses
// the keyboard, so none sticks.
import { holdKeys, readStatus } from '../wasm/protocol'
import type { Run } from '../wasm/run'
import { gameOver } from './game-over'
import { keyDown, type KeyEventLike, keyUp } from './key-events'
import type { KeyHolder } from './keys'

const keyEvent = (event: KeyboardEvent): KeyEventLike => ({
  code: event.code,
  repeat: event.repeat,
  ctrlKey: event.ctrlKey,
  altKey: event.altKey,
  metaKey: event.metaKey,
  target: event.target instanceof HTMLElement ? event.target : null,
  preventDefault: () => {
    event.preventDefault()
  },
})

/** Wires the window's keys to `holder` and the run `current` gives; returns the call that lets
 * every key go, for a new battle. `mine` says whether a key that goes down at a target is the
 * game's: always on a page of its own. A key that goes up is let go wherever it does. */
export function wireKeys(
  holder: KeyHolder,
  current: () => Run | undefined,
  mine: (target: EventTarget | null) => boolean = () => true,
): () => void {
  const frame = (): number => {
    const run = current()
    return run === undefined ? 0 : readStatus(run.control).frame
  }
  // A game takes keys while it runs: not before it starts, after it failed or once it finished,
  // when the keys stay the browser's.
  const taking = (): boolean => {
    const run = current()
    return run !== undefined && !gameOver(run)
  }
  const write = (bits: number | undefined): void => {
    const run = current()
    if (run !== undefined && bits !== undefined) holdKeys(run.control, bits)
  }
  const release = (): void => {
    holder.reset()
    write(0)
  }
  window.addEventListener('keydown', (event) => {
    write(keyDown(holder, keyEvent(event), frame(), taking() && mine(event.target)))
  })
  window.addEventListener('keyup', (event) => {
    write(keyUp(holder, keyEvent(event), frame()))
  })
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') release()
  })
  return release
}
