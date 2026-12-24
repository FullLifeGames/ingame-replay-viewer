// The add-on's entry. It runs on every page of Showdown's client, of our stand-in for it and of our
// live page; `start.ts` chooses the half once the document has loaded.

import { livePages, managerStore, managerWindow } from './gm'
import { roomScreen } from './room-screen'
import type { ShowdownPage } from './room-screen'
import { startRoomView } from './room-view'
import { startAddon } from './start'

const win = managerWindow()
// The Gen 5 page runs its own clock for the game and replaces `Date.now` (fixClock in
// src/web/gen5/core-runtime.ts). The add-on starts before the page's scripts, so it keeps the
// browser's clock for the time it writes: the Showdown tab compares that time with its own.
const pages = livePages()
const browserNow = Date.now.bind(Date)

startAddon(win, managerStore(), {
  showdown: {
    now: () => Date.now(),
    every: (ms, tick) => {
      const timer = win.setInterval(tick, ms)
      return () => {
        win.clearInterval(timer)
      }
    },
  },
  page: browserNow,
  room:
    pages.length === 0
      ? undefined
      : (half) => {
          startRoomView(roomScreen(win as unknown as ShowdownPage, half, pages))
        },
})
