// The live panel on the Gen 5 page (#178): the steps, Join my battle, and the line for the Showdown
// tab (`#link`, D3). It waits for the add-on (addon-link.ts) and for the build files, then joins
// the game to the add-on (src/web/live/join.ts). Without the add-on it offers the script to install.
// In Showdown's battle room (in-room.ts, #247) the press on Showdown's page was the join's, so the
// panel joins by itself, and its line says the room's words (../live/room-words.ts).
import type { LiveChoice } from '../../live/choice.ts'
import { whenAddon } from '../practice/addon-link.ts'
import { element } from '../practice/elements.ts'
import { ADDON_SCRIPT, LIVE_PAGE_PATH } from '../practice/live-names.ts'
import { SAID } from '../practice/live-said.ts'
import { type JoinDeps, type JoinedGame, joinGame } from '../live/join.ts'
import type { Words } from '../live/room-words.ts'

export interface LivePanel {
  /** Hands the game's pick to the add-on once the panel has joined them. */
  readonly chose: (choice: LiveChoice) => void
  /** Shows the panel. Join opens once the add-on is there and `ready` resolved true; with `room`,
   * the page then joins by itself as soon as `room` resolves. */
  readonly start: (
    live: JoinDeps['live'],
    ready: Promise<boolean>,
    room?: Promise<unknown>,
  ) => Promise<void>
}

const PAGE = 'the Gen 5 page'

function viewOf() {
  return {
    section: element(PAGE, 'live', HTMLElement),
    install: element(PAGE, 'live-install', HTMLParagraphElement),
    join: element(PAGE, 'join', HTMLButtonElement),
    link: element(PAGE, 'link', HTMLParagraphElement),
  }
}

/** The panel of a page in live play; `words` puts its line in the words of where the page stands. */
export function livePanel(words: Words): LivePanel {
  let game: JoinedGame | undefined
  return {
    chose: (choice) => {
      game?.chose(choice)
    },
    start: async (live, ready, room) => {
      const view = viewOf()
      view.section.hidden = false
      const say = (line: string) => {
        view.link.textContent = words(line)
      }
      const found = await whenAddon(window)
      if ('install' in found) {
        say(SAID.noAddon)
        const anchor = document.createElement('a')
        anchor.href = `${LIVE_PAGE_PATH}${ADDON_SCRIPT}`
        anchor.textContent = 'Install the add-on'
        view.install.replaceChildren(anchor)
        view.install.hidden = false
        return
      }
      if (!(await ready)) return
      const wait = (ms: number, then: () => void) => window.setTimeout(then, ms)
      const joined = joinGame({ addon: found.addon, live, say, wait })
      game = joined
      view.join.addEventListener('click', () => {
        joined.join()
      })
      view.join.disabled = false
      if (room === undefined) return
      await room
      joined.join()
    },
  }
}
