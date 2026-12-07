// The Gen 5 page's option to hide the pale disc under the Pokémon in a film set (#182). The page
// keeps the choice in the browser's localStorage under one key, and each start of a replay or a
// live battle reads it, so a change takes hold from the next start (J3 a). The disc stays drawn
// unless the visitor asked to hide it. A browser may refuse its storage: each read and write runs
// in a try, and a refused write keeps the choice for as long as the page stays open.
import type { EntryOptions } from '../../gen5/replay-run.ts'

/** What a film set shows under the Pokémon: the disc hidden, or drawn as the game draws it. */
export type DiscChoice = NonNullable<EntryOptions['disc']>

/** The one key the page stores the option under. */
export const DISC_KEY = 'irv-gen5-disc'

/** The part of the browser's Storage the option uses. */
export interface OptionStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** The checkbox as the option wires it. */
export interface DiscBox {
  checked: boolean
  addEventListener(type: 'change', listener: () => void): void
}

export interface DiscOption {
  /** The choice as it stands now; each start reads it. */
  read: () => DiscChoice
  /** Stores the choice; false when the browser refused it, which keeps it for this page alone. */
  set: (disc: DiscChoice) => boolean
}

/** The option over `store`, a function since reading localStorage itself may throw. */
export function discOption(store: () => OptionStore): DiscOption {
  let kept: DiscChoice | undefined
  return {
    read: () => {
      if (kept !== undefined) return kept
      try {
        return store().getItem(DISC_KEY) === 'hidden' ? 'hidden' : 'shown'
      } catch {
        return 'shown'
      }
    },
    set: (disc) => {
      try {
        store().setItem(DISC_KEY, disc)
        kept = undefined
        return true
      } catch {
        kept = disc
        return false
      }
    },
  }
}

/** Ticks `box` from the stored choice and stores each change of it. */
export function wireDiscBox(box: DiscBox | null, option: DiscOption): void {
  if (box === null) return
  box.checked = option.read() === 'hidden'
  box.addEventListener('change', () => {
    option.set(box.checked ? 'hidden' : 'shown')
  })
}
