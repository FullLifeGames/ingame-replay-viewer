// What the browser keeps of the player's choice of the views in Showdown's battle room (#257):
// which screens show, and where both stand. It lies in the frame's `localStorage`, which a browser
// keeps per site around the frame. A store that refuses, or that holds anything else, leaves the
// player without a choice: the page then goes by its own rules.
import { isRecord } from '../../live/relay.ts'
import { isStandWord, isView, type StandChoice, type ViewWord } from './room-port.ts'

/** The one key the page stores the choice under. */
const VIEW_KEY = 'irv-room-view'

export interface ViewChoice {
  readonly view?: ViewWord | undefined
  readonly stand?: StandChoice | undefined
}

/** The part of the browser's Storage that the choice uses. */
export interface ViewStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const viewIn = (value: unknown) => (typeof value === 'string' && isView(value) ? value : undefined)

const standIn = (value: unknown) =>
  typeof value === 'string' && isStandWord(value) && value !== 'auto' ? value : undefined

/** The memory over `store`, a function since reading `localStorage` itself may throw. */
export function viewMemory(store: () => ViewStore) {
  return {
    read: (): ViewChoice => {
      try {
        const kept: unknown = JSON.parse(store().getItem(VIEW_KEY) ?? 'null')
        return isRecord(kept) ? { view: viewIn(kept.view), stand: standIn(kept.stand) } : {}
      } catch {
        return {}
      }
    },
    write: (choice: ViewChoice): void => {
      try {
        store().setItem(VIEW_KEY, JSON.stringify(choice))
      } catch {
        // The choice then holds for as long as the page stays open.
      }
    },
  }
}
