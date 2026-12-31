// One choice of the player's on the Gen 5 page, kept in the browser's localStorage under one key:
// the disc's option (disc-option.ts) and the scenery (scenery-option.ts). A browser may refuse its
// storage, so the store comes as a function and each read and write runs in a try. A refused write
// keeps the choice for as long as the page stays open.

/** The part of the browser's Storage an option uses. */
export interface OptionStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface KeptOption<T> {
  /** The choice as it stands now. */
  read: () => T
  /** Stores the choice; false when the browser refused it, which keeps it for this page alone. */
  set: (value: T) => boolean
}

/** How a choice reads from the stored text, null where none is stored, and goes back into it. */
export interface OptionText<T> {
  readonly key: string
  readonly parse: (text: string | null) => T
  readonly text: (value: T) => string
}

/** The option over `store`, a function since reading localStorage itself may throw. */
export function keptOption<T>(
  store: () => OptionStore,
  { key, parse, text }: OptionText<T>,
): KeptOption<T> {
  let kept: { readonly value: T } | undefined
  return {
    read: () => {
      if (kept !== undefined) return kept.value
      try {
        return parse(store().getItem(key))
      } catch {
        return parse(null)
      }
    },
    set: (value) => {
      try {
        store().setItem(key, text(value))
        kept = undefined
        return true
      } catch {
        kept = { value }
        return false
      }
    },
  }
}
