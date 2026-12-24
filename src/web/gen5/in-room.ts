// Black 2's live page in a frame in Showdown's battle room (#247). The add-on hands it a port
// (../live/room-port.ts), and the page makes `window.irvAddon` from it, so the rest of the page joins
// and plays as in a tab of its own. It shows a bar and the game alone (in-room.css): the live lines,
// the way back to Showdown's view and full screen. Both screens show whole at every size of the
// frame, stacked or beside each other, whichever is larger (../addon/room-place.ts). The browser may
// keep no Web Locks, no `crypto.subtle` and no wake lock here: a frame in a page over plain http is
// no secure context. Nothing in this module needs one.
import './in-room.css'

import { addonOf } from '../addon/page.ts'
import { portStore, type PortStore } from '../addon/port-store.ts'
import { BLACK2 } from '../addon/room-game.ts'
import { fitScreens, type Layout } from '../addon/room-place.ts'
import {
  hearWords,
  isRoomFrame,
  PORT_MS,
  ROOM_BAR,
  sayWord,
  takePort,
  TO_PAGE,
  type ToPage,
} from '../live/room-port.ts'
import { element } from '../practice/elements.ts'
import { gameSound } from './jump-sound.ts'
import { type Look, type Note, roomNote } from './room-note.ts'

// main.ts replaces `Date.now` with the game's clock (fixClock) after its imports ran. The Showdown
// tab compares the time of the join with its own.
const browserNow = Date.now.bind(Date)

const LOOK_MS = 500

/** The core's option for the place of the two screens, and its value for each layout. */
const LAYOUT_OPTION = 'melonds_screen_layout'
const LAYOUTS: Readonly<Record<Layout, string>> = { stacked: 'Top/Bottom', side: 'Left/Right' }

export interface Room {
  /** Resolves once the add-on's port and the game file are there: the page joins then. */
  readonly ready: Promise<unknown>
  /** The game file is picked: the game takes the prompt's place. */
  readonly picked: () => void
}

const PAGE = 'the Gen 5 page in the battle room'
const box = (id: string) => element(PAGE, id, HTMLElement)
const button = (id: string) => element(PAGE, id, HTMLButtonElement)

/** Gives the keys to the game, or to the prompt's button before there is a game. */
function focusGame(): void {
  if (!box('room-pick').hidden) button('room-file').focus()
  else window.EJS_emulator?.elements?.parent.focus()
}

/** Asks for the game file in the game's place. The status line stands there until the pick, so a
 * wrong file's sentence does too. A kept game file enters here (#247, step 6): with one at hand, it
 * goes the way of a pick from the field and this prompt stays away. */
function askForFile(): () => void {
  const status = box('status')
  box('room-pick').append(status)
  box('room-pick').hidden = false
  button('room-file').addEventListener('click', () => {
    element(PAGE, 'dump', HTMLInputElement).click()
  })
  return () => {
    box('room-lines').append(status)
    box('room-pick').hidden = true
  }
}

/** Fits the screens into the stage at each size of the frame; `tell` hands the layout to the core
 * once it runs, and again after each change. */
function fitGame(): { look: () => void } {
  let layout: Layout | undefined
  let told: Layout | undefined
  const tell = () => {
    const game = window.EJS_emulator?.gameManager
    if (!window.gen5.started() || game === undefined || layout === undefined) return
    if (layout === told) return
    game.setVariable(LAYOUT_OPTION, LAYOUTS[layout])
    told = layout
  }
  const place = () => {
    const { clientWidth: width, clientHeight: height } = box('stage')
    // A frame without a size is out of sight: the game keeps its place.
    if (width === 0 || height === 0) return
    const fit = fitScreens({ width, height }, BLACK2.screens)
    layout = fit.layout
    for (const side of ['left', 'top', 'width', 'height'] as const) {
      box('screen').style[side] = `${String(Math.floor(fit.picture[side]))}px`
    }
  }
  place()
  // The core reads its canvas at the same event. This listener comes first, so the canvas has its
  // new size by then.
  window.addEventListener('resize', () => {
    place()
    tell()
  })
  return { look: tell }
}

/** Whether the browser draws with WebGL at all. */
function hasWebGl(): boolean {
  const canvas = document.createElement('canvas')
  return (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) !== null
}

const audioOf = () => window.EJS_emulator?.gameManager?.Module.AL?.currentCtx?.audioCtx

/** What the page finds of the game now. */
function lookAt(failed: Look['failed'], alone: boolean): Look {
  const progress = window.gen5.live?.progress()
  return {
    alone,
    started: window.gen5.started(),
    failed,
    stopped: progress?.phase === 'stopped' ? progress.stopped : undefined,
    audio: audioOf()?.state,
    frame: window.gen5.frames(),
  }
}

/** Shows `shown` in the game's place, or takes the note away. */
function showNote(shown: Note | undefined): void {
  const { kind, text } = shown ?? { kind: '', text: '' }
  const note = box('room-note')
  note.hidden = shown === undefined
  note.dataset.kind = kind
  const line = note.querySelector('p')
  if (line && line.textContent !== text) line.textContent = text
}

/** Whether the add-on let its time pass without a port. */
function portWatch(): { alone: () => boolean; came: () => void } {
  let came = false
  let late = false
  setTimeout(() => {
    late = true
  }, PORT_MS)
  return {
    alone: () => late && !came,
    came: () => {
      came = true
    },
  }
}

/** Keeps the note up to date, and takes a click or a key as the press the sound waits for. */
function notes(alone: () => boolean): { look: () => void } {
  const note = box('room-note')
  let last: Look | undefined
  let failed: Look['failed']
  const look = () => {
    if (window.EJS_emulator?.failedToStart === true) failed ??= hasWebGl() ? 'other' : 'webgl'
    const now = lookAt(failed, alone())
    showNote(roomNote(now, last))
    last = now
  }
  const wake = () => {
    if (note.dataset.kind !== 'sound') return
    showNote(undefined)
    last = undefined
    void audioOf()?.resume()
    focusGame()
  }
  note.addEventListener('click', wake)
  window.addEventListener('keydown', wake)
  return { look }
}

/** The bar's full screen, for the frame's page alone. Escape leaves it too. */
function wireFullScreen(): void {
  const full = button('room-full')
  full.hidden = !document.fullscreenEnabled
  full.addEventListener('click', () => {
    if (document.fullscreenElement !== null) void document.exitFullscreen()
    // A browser that refuses leaves the game where it is.
    else document.documentElement.requestFullscreen().catch(() => undefined)
    focusGame()
  })
  document.addEventListener('fullscreenchange', () => {
    full.textContent = document.fullscreenElement === null ? 'Full screen' : 'Leave full screen'
  })
}

/** The compact view: the bar with the live lines, and the game under it. */
function showBar(): void {
  document.documentElement.classList.add('in-room')
  document.documentElement.style.setProperty('--room-bar', `${String(ROOM_BAR)}px`)
  box('room-bar').hidden = false
  box('room-lines').append(box('link'), box('above-game'))
}

/** The game's sound while the frame is out of sight: off, and back as it was after. */
function soundAway(): { away: (gone: boolean) => void; look: () => void } {
  const sound = gameSound(() => window.EJS_emulator)
  let gone = false
  return {
    away: (now) => {
      if (now) sound.hush()
      else if (gone) sound.restore()
      gone = now
    },
    // A sound that starts while the frame is out of sight stays silent too.
    look: () => {
      if (gone) sound.hush()
    },
  }
}

/** Connects `store` to the add-on once it hands its port, and the bar's way back with it. */
function connected(store: PortStore, heard: (word: ToPage) => void): Promise<void> {
  const back = button('room-back')
  return new Promise((resolve) => {
    takePort(window, (port) => {
      hearWords(port, TO_PAGE, heard)
      store.connect(port)
      back.disabled = false
      back.addEventListener('click', () => {
        if (document.fullscreenElement !== null) void document.exitFullscreen()
        focusGame()
        sayWord(port, 'back')
      })
      resolve()
    })
  })
}

/** Sets the page up for Showdown's battle room; undefined in a tab of its own. */
export function inRoom(): Room | undefined {
  if (!isRoomFrame(window)) return undefined
  showBar()
  const store = portStore('page')
  Object.assign(window, { irvAddon: addonOf(store, browserNow) })
  const takeFile = askForFile()
  const watch = portWatch()
  const parts = [fitGame(), notes(watch.alone), soundAway()] as const
  setInterval(() => {
    for (const part of parts) part.look()
  }, LOOK_MS)
  wireFullScreen()
  // The frame takes the keys on a press beside its buttons too, and on the tab key.
  window.addEventListener('focus', () => {
    if (document.activeElement === document.body) focusGame()
  })
  const port = connected(store, (word) => {
    if (word === 'focus') {
      window.focus()
      focusGame()
    } else parts[2].away(word === 'hidden')
  })
  void port.then(watch.came)
  let picked: () => void = () => undefined
  const file = new Promise<void>((resolve) => {
    picked = () => {
      takeFile()
      resolve()
    }
  })
  return { ready: Promise.all([port, file]), picked }
}
