// What the browser keeps of the player's choices in Showdown's battle room (#257, #268): which
// screens show, where both stand, and the size of the frame. It lies in the frame's `localStorage`,
// which a browser keeps per site around the frame. A store that refuses, or that holds anything
// else, leaves the player without a choice: the page then goes by its own rules.
import { isRecord } from '../../live/relay.ts'
import {
  isSizeWord,
  isStandWord,
  isView,
  type SizeWord,
  type StandChoice,
  type ViewWord,
} from './room-port.ts'

/** The one key the page stores the choice under. */
const VIEW_KEY = 'irv-room-view'

export interface ViewChoice {
  readonly view?: ViewWord | undefined
  readonly stand?: StandChoice | undefined
  readonly size?: SizeWord | undefined
}

/** The part of the browser's Storage that the choice uses. */
export interface ViewStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const viewIn = (value: unknown) => (typeof value === 'string' && isView(value) ? value : undefined)

const standIn = (value: unknown) =>
  typeof value === 'string' && isStandWord(value) && value !== 'auto' ? value : undefined

const sizeIn = (value: unknown) =>
  typeof value === 'string' && isSizeWord(value) ? value : undefined

/** The memory over `store`, a function since reading `localStorage` itself may throw. */
export function viewMemory(store: () => ViewStore) {
  const read = (): ViewChoice => {
    try {
      const kept: unknown = JSON.parse(store().getItem(VIEW_KEY) ?? 'null')
      if (!isRecord(kept)) return {}
      return { view: viewIn(kept.view), stand: standIn(kept.stand), size: sizeIn(kept.size) }
    } catch {
      return {}
    }
  }
  return {
    read,
    /** Keeps `made` beside what the store holds: the views and the size each write their own. */
    write: (made: ViewChoice): void => {
      try {
        store().setItem(VIEW_KEY, JSON.stringify({ ...read(), ...made }))
      } catch {
        // The choice then holds for as long as the page stays open.
      }
    },
  }
}
