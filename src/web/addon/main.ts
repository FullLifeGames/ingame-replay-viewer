// The add-on's entry. Showdown shows a battle under `/battle-…`, and so does our stand-in for it:
// there the Showdown half starts. On every other page the page half looks for our live page's mark.

import { managerStore, managerWindow } from './gm'
import { startPageHalf } from './page'
import { startShowdownHalf } from './showdown'

const win = managerWindow()
const now = () => Date.now()
// The Gen 5 page runs its own clock for the game and replaces `Date.now` (fixClock in
// src/web/gen5/core-runtime.ts). The add-on starts before the page's scripts, so it keeps the
// browser's clock for the time it writes: the Showdown tab compares that time with its own.
const browserNow = Date.now.bind(Date)

if (win.location.pathname.startsWith('/battle-')) {
  startShowdownHalf(win, managerStore(), {
    now,
    every: (ms, tick) => {
      const timer = win.setInterval(tick, ms)
      return () => {
        win.clearInterval(timer)
      }
    },
  })
} else {
  startPageHalf(win, managerStore(), browserNow)
}
