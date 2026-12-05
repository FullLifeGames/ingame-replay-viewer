// The add-on's entry. Showdown shows a battle under `/battle-…`, and so does our stand-in for it:
// there the Showdown half starts. On every other page the page half looks for our live page's mark.

import { managerStore, managerWindow } from './gm'
import { startPageHalf } from './page'
import { startShowdownHalf } from './showdown'

const win = managerWindow()
const now = () => Date.now()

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
  startPageHalf(win, managerStore(), now)
}
