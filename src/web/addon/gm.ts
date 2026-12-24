// The script manager's storage behind one interface. Violentmonkey defines these functions for the
// add-on alone; the header grants exactly them, and the two tabs talk through them (design of #178).

import type { StartWindow } from './start'

declare function GM_getValue(key: string): unknown
declare function GM_setValue(key: string, value: unknown): void
declare function GM_deleteValue(key: string): void
declare function GM_addValueChangeListener(
  key: string,
  listener: (key: string, old: unknown, value: unknown, remote: boolean) => void,
): unknown
declare const unsafeWindow: ManagerWindow
/** The line that the page server writes before the bundle (scripts/live-serve-routes.ts). */
declare const irvPages: readonly string[] | undefined

/** A value store that both tabs share: a change in one wakes the listeners of both. */
export interface Store {
  get(key: string): unknown
  set(key: string, value: unknown): void
  remove(key: string): void
  /** Calls `listener` with the new value, or none when the value was deleted. */
  listen(key: string, listener: (value: unknown, remote: boolean) => void): void
}

/** The script manager's storage. */
export const managerStore = (): Store => ({
  get: (key) => GM_getValue(key),
  set: (key, value) => {
    GM_setValue(key, value)
  },
  remove: (key) => {
    GM_deleteValue(key)
  },
  listen: (key, listener) => {
    GM_addValueChangeListener(key, (_key, _old, value, remote) => {
      listener(value, remote)
    })
  },
})

/** The parts of the page's window that the add-on touches, named without the DOM's types. */
export type ManagerWindow = StartWindow & {
  setInterval(handler: () => void, ms: number): number
  clearInterval(timer: number): void
}

/** The page's own window, which the add-on reaches through the manager. */
export const managerWindow = (): ManagerWindow => unsafeWindow

/** The addresses of our live page, for its frame in the battle room; none in an add-on that a spec
 * bundles by itself. */
export const livePages = (): readonly string[] => (typeof irvPages === 'undefined' ? [] : irvPages)
