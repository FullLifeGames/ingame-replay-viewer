// The side the Gen 5 page watches from (#220). A next replay needs a reload, since the pick of the
// dump starts the game for good, so the page keeps the choice in the tab's sessionStorage: it
// holds across the reload and ends with the tab. A browser may refuse its storage: each read and
// write runs in a try, and a refused write keeps the choice for as long as the page stays open.
import type { Player } from '../../script/types.ts'
import type { OptionStore } from './disc-option.ts'

/** The one key the page stores the side under. */
export const NEAR_KEY = 'irv-gen5-near'

export interface NearChoice {
  /** The player on the near side. */
  read: () => Player
  set: (near: Player) => void
}

/** The choice over `store`, a function since reading sessionStorage itself may throw. */
export function nearChoice(store: () => OptionStore): NearChoice {
  let kept: Player | undefined
  return {
    read: () => {
      if (kept !== undefined) return kept
      try {
        return store().getItem(NEAR_KEY) === 'p2' ? 'p2' : 'p1'
      } catch {
        return 'p1'
      }
    },
    set: (near) => {
      try {
        store().setItem(NEAR_KEY, near)
        kept = undefined
      } catch {
        kept = near
      }
    },
  }
}
