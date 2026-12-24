// The tab's part of the battle room: a second Showdown half, on a store of the tab's own
// (`port-store.ts`), for the live page in a frame over the battle. The store's `connect` takes the
// port to that page, and `followed` says which room the frame belongs to.

import type { Followed } from './followed'
import type { ShowdownWindow } from './client'
import { portStore } from './port-store'
import type { PortStore } from './port-store'
import { startShowdownHalf } from './showdown'
import type { Clock } from './showdown'

export interface RoomHalf extends Followed {
  readonly store: PortStore
}

export function startRoomHalf(win: ShowdownWindow, clock: Clock): RoomHalf {
  const store = portStore('showdown')
  return { store, ...startShowdownHalf(win, store, clock) }
}
