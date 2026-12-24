// The way a page runs the module (#248), decided here alone. A page with shared memory runs it in a
// worker, whose thread blocks at each frame (worker.ts). A frame in another site's page gets no
// shared memory: there the module runs on the page's own thread, and the browser suspends it at
// each frame (own-thread.ts), if it can.
import type { RunMemory } from './protocol.ts'
import { suspendingApi } from './suspending.ts'

export type ModuleWay = 'worker' | 'page'

/** Why a page has no way: no shared memory for a worker, and a browser that suspends no module. */
type NoWay = 'no-suspension'

/** What the browser gives the page. */
export interface BrowserHas {
  readonly crossOriginIsolated: boolean
  readonly sharedMemory: boolean
  readonly suspends: boolean
}

/** The worker wherever it works, else the page's own thread, else why neither does. */
export function moduleWay(has: BrowserHas): ModuleWay | NoWay {
  if (has.crossOriginIsolated && has.sharedMemory) return 'worker'
  return has.suspends ? 'page' : 'no-suspension'
}

/** The way on this page. */
export const wayHere = (): ModuleWay | NoWay =>
  moduleWay({
    crossOriginIsolated: globalThis.crossOriginIsolated,
    sharedMemory: typeof SharedArrayBuffer !== 'undefined',
    suspends: suspendingApi() !== undefined,
  })

/** The memory a run of `way` shares with its page. */
export const memoryOf = (way: ModuleWay | NoWay): RunMemory =>
  way === 'worker' ? 'shared' : 'plain'
