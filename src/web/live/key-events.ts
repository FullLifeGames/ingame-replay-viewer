// The Emerald page's key events (#193): which a key the game takes, and the bits to write after
// it. The window's listeners (main.ts) call these two; they hold no DOM, so a Node spec covers them.
import type { KeyHolder } from './keys'

/** What the handlers read of a keyboard event. */
export interface KeyEventLike {
  readonly code: string
  readonly repeat: boolean
  readonly ctrlKey: boolean
  readonly altKey: boolean
  readonly metaKey: boolean
  readonly target: {
    readonly tagName?: string
    readonly type?: string
    readonly isContentEditable?: boolean
  } | null
  preventDefault(): void
}

const TYPING = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

/** A field the player types in. A file field is none: its keys belong to the game. */
const typedIn = ({ target }: KeyEventLike): boolean =>
  target !== null &&
  ((TYPING.has(target.tagName ?? '') && target.type !== 'file') ||
    target.isContentEditable === true)

const usedByBrowser = ({ ctrlKey, altKey, metaKey }: KeyEventLike): boolean =>
  ctrlKey || altKey || metaKey

/**
 * A key went down at game frame `frame`. `taking` says whether a game is there to take keys: with
 * none, every key stays the browser's, so Enter still presses a focused button. Returns the bits
 * to write when the game takes the key and undefined otherwise. The browser's own use of a mapped
 * key stops, its repeat too, so Enter on a focused button clicks nothing; the repeat presses
 * nothing, since a key that went down before the window came back is not a new press. Keys typed
 * in a field and keys with Ctrl, Alt or Meta stay the browser's.
 */
export function keyDown(
  holder: KeyHolder,
  event: KeyEventLike,
  frame: number,
  taking: boolean,
): number | undefined {
  if (!taking || typedIn(event) || usedByBrowser(event)) return undefined
  if (event.repeat) {
    if (holder.knows(event.code)) event.preventDefault()
    return undefined
  }
  if (!holder.press(event.code, frame)) return undefined
  event.preventDefault()
  return holder.bits(frame)
}

/** A key went up at game frame `frame`, wherever the focus is. Returns the bits, or undefined for
 * a key the game never took. */
export function keyUp(holder: KeyHolder, event: KeyEventLike, frame: number): number | undefined {
  return holder.lift(event.code) ? holder.bits(frame) : undefined
}
