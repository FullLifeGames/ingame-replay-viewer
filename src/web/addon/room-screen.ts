// The browser's side of the room's view (#247): Showdown's page as room-view.ts sees it, and our two
// elements on its body, the button and the frame.

import { clientOf, hasRoom } from './client'
import type { ShowdownWindow } from './client'
import { ROOM_CSS } from './room-css'
import { roomFrame } from './room-frame'
import type { RoomHalf } from './room-half'
import { watchInfoBox } from './room-info-box'
import { pagesAt, roomPage } from './room-pages'
import { showdownSound } from './room-sound'
import type { ViewButton, ViewParts } from './room-view'
import { sightOf, typingIn } from './room-watch'
import { wideColumn } from './room-wide'
import { suspendingApi } from '../wasm/suspending'

/** The one button, put on the body when it first shows. It takes the focus at its press, in the
 * browsers too that give a pressed button none, so the chat no longer holds it. */
function viewButton(document: Document): (button: ViewButton | undefined) => void {
  const element = document.createElement('button')
  element.id = 'irv-play'
  element.type = 'button'
  let shown: ViewButton | undefined
  element.addEventListener('click', () => {
    element.focus()
    shown?.press?.()
  })
  return (button) => {
    shown = button
    element.style.visibility = button === undefined ? 'hidden' : 'visible'
    if (button === undefined) return
    if (element.textContent !== button.text) element.textContent = button.text
    element.disabled = button.press === undefined
    element.style.left = `${String(button.left)}px`
    element.style.top = `${String(button.top)}px`
    element.style.transform = `scale(${String(button.scale)})`
    if (!element.isConnected) document.body.append(element)
  }
}

/** The window of Showdown's page, with the DOM's types and the client's names. */
export type ShowdownPage = Window &
  ShowdownWindow & { readonly BattleSound?: unknown; readonly Dex?: unknown }

/** Showdown's page `win` for the view; `pages` are our live pages' addresses. */
export function roomScreen(win: ShowdownPage, half: RoomHalf, pages: readonly string[]): ViewParts {
  const { document } = win
  const style = document.createElement('style')
  style.textContent = ROOM_CSS
  document.head.append(style)
  watchInfoBox(document)
  return {
    half,
    sight: (room) => sightOf(document, room),
    typing: () => typingIn(document),
    size: () => ({ width: win.innerWidth, height: win.innerHeight }),
    ratio: () => win.devicePixelRatio,
    widen: wideColumn(win),
    holds: (room) => hasRoom(clientOf(win), room),
    button: viewButton(document),
    // The script stands in the page's own realm (`@inject-into page`), and what the engine there
    // can do, our frame in the same browser can do too.
    suspends: suspendingApi() !== undefined,
    serves: (game) => pagesAt(pages, game.page).length > 0,
    frame: (game, heard) => {
      const page = roomPage(pages, win.location.protocol, game.page)
      return roomFrame({ document, page, store: half.store }, game.name, heard)
    },
    sound: showdownSound(win),
    nextLook: (look) => {
      win.requestAnimationFrame(look)
    },
    now: () => win.performance.now(),
  }
}
