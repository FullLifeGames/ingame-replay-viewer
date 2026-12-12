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
  readonly target: { readonly tagName?: string; readonly isContentEditable?: boolean } | null
  preventDefault(): void
}

const TYPING = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

const typedIn = ({ target }: KeyEventLike): boolean =>
  target !== null && (TYPING.has(target.tagName ?? '') || target.isContentEditable === true)

const usedByBrowser = ({ ctrlKey, altKey, metaKey }: KeyEventLike): boolean =>
  ctrlKey || altKey || metaKey

/**
 * A key went down at game frame `frame`. Returns the bits to write when the game takes the key
 * and undefined otherwise. The browser's own use of a mapped key stops, its repeat too, so Enter
 * on a focused button clicks nothing. Keys typed in a field and keys with Ctrl, Alt or Meta stay
 * the browser's.
 */
export function keyDown(holder: KeyHolder, event: KeyEventLike, frame: number): number | undefined {
  if (typedIn(event) || usedByBrowser(event)) return undefined
  if (event.repeat) {
    // A held key's repeat adds nothing, but the browser must not act on it either.
    if (holder.bits(frame) !== 0 || holder.press(event.code, frame)) event.preventDefault()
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
