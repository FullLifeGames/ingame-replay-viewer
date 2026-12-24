// Black 2's live page in a frame in Showdown's battle room (#247). The add-on hands it a port
// (../live/room-port.ts), and the page makes `window.irvAddon` from it, so the rest of the page joins
// and plays as in a tab of its own. It shows a bar and the game alone (in-room.css): the live lines,
// the way back to Showdown's view, the list of what the game does not show (room-list.ts), the sound
// and full screen (room-bar.ts). The browser keeps the picked game file for the next battle
// (room-kept.ts). Both screens show whole at every size of the
// frame, stacked or beside each other, whichever is larger (../addon/room-place.ts). The browser may
// keep no Web Locks, no `crypto.subtle` and no wake lock here: a frame in a page over plain http is
// no secure context. Nothing in this module needs one.
import './in-room.css'

import { addonOf } from '../addon/page.ts'
import { portStore, type PortStore } from '../addon/port-store.ts'
import { BLACK2 } from '../addon/room-game.ts'
import { fitScreens, type Layout } from '../addon/room-place.ts'
import { indexedBox, keptFile } from '../kept-file.ts'
import {
  hearWords,
  isRoomFrame,
  PORT_MS,
  ROOM_BAR,
  takePort,
  TO_PAGE,
  type ToPage,
} from '../live/room-port.ts'
import { roomWords } from '../live/room-words.ts'
import { element } from '../practice/elements.ts'
import { isBlack2 } from './dump-header.ts'
import { gameSound } from './jump-sound.ts'
import { wayBack, wireFullScreen, wireKept, wireSound } from '../live/room-bar.ts'
import { roomKept } from '../live/room-kept.ts'
import { roomList } from '../live/room-list.ts'
import { isOver, type Look, type Note, roomNote } from './room-note.ts'
import { roomPanels, type RoomPanels } from '../live/room-panel.ts'
import { type RoomSilence, roomSilence } from '../live/room-silence.ts'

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
  /** The page plays with `file`: the game takes the prompt's place, and the browser keeps it. */
  readonly picked: (file: File) => void
  /** Takes the kept game file through `use`, the way of a picked one, or shows the prompt. */
  readonly takeKept: (use: (file: File) => Promise<void>) => void
}

const PAGE = 'the Gen 5 page in the battle room'
const box = (id: string) => element(PAGE, id, HTMLElement)
const button = (id: string) => element(PAGE, id, HTMLButtonElement)

/** Gives the keys to the game, or to the prompt's button before there is a game. */
function focusGame(): void {
  if (!box('room-pick').hidden) button('room-file').focus()
  else window.EJS_emulator?.elements?.parent.focus()
}

/** The prompt for the game file in the game's place. The status line stands there with it, so a
 * wrong file's sentence does too; else it stands in the bar. */
function filePrompt() {
  const status = box('status')
  button('room-file').addEventListener('click', () => {
    element(PAGE, 'dump', HTMLInputElement).click()
  })
  return {
    ask: () => {
      box('room-pick').append(status)
      box('room-pick').hidden = false
    },
    taken: () => {
      box('room-lines').append(status)
      box('room-pick').hidden = true
    },
  }
}

/** The room's file: the kept one, or the one picked at the prompt. `came` resolves with it. */
function gameFile(panels: RoomPanels) {
  const prompt = filePrompt()
  const panel = wireKept(panels, () => void kept.forget())
  const store = keptFile(indexedBox(), 'black2', isBlack2)
  const kept = roomKept(store, panel, BLACK2.name)
  let arrived: () => void = () => undefined
  const came = new Promise<void>((resolve) => {
    arrived = resolve
  })
  return {
    came,
    picked: (file: File) => {
      prompt.taken()
      kept.picked(file)
      arrived()
    },
    takeKept: (use: (file: File) => Promise<void>) => void kept.start(use, prompt.ask),
    look: (over: boolean) => {
      kept.look(window.gen5.started(), over)
    },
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
    stopped: progress?.phase === 'stopped' ? roomWords(progress.stopped ?? '') : undefined,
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

/** Keeps the note up to date, and takes a click or a key as the press the sound waits for. Each
 * look tells `over` whether the game is over. */
function notes(alone: () => boolean, over: (ended: boolean) => void): { look: () => void } {
  const note = box('room-note')
  let last: Look | undefined
  let failed: Look['failed']
  const look = () => {
    if (window.EJS_emulator?.failedToStart === true) failed ??= hasWebGl() ? 'other' : 'webgl'
    const now = lookAt(failed, alone())
    showNote(roomNote(now, last))
    over(isOver(window.gen5.live?.progress().phase, failed))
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

/** The compact view: the bar with the live lines, and the game under it. */
function showBar(): void {
  document.documentElement.classList.add('in-room')
  document.documentElement.style.setProperty('--room-bar', `${String(ROOM_BAR)}px`)
  box('room-bar').hidden = false
  box('room-lines').append(box('link'), box('above-game'))
}

/** Connects `store` to the add-on once it hands its port, and the bar's way back with it. */
function connected(
  store: PortStore,
  back: ReturnType<typeof wayBack>,
  heard: (word: ToPage) => void,
): Promise<void> {
  return new Promise((resolve) => {
    takePort(window, (port) => {
      hearWords(port, TO_PAGE, heard)
      store.connect(port)
      back.connect(port)
      resolve()
    })
  })
}

/** The bar's buttons; `keys` gives the keys to the open panel, else to the game. */
function bar(silence: RoomSilence) {
  const panels = roomPanels(focusGame)
  const { keys } = panels
  roomList(panels)
  wireSound(silence, keys)
  wireFullScreen(keys)
  return { panels, back: wayBack(keys) }
}

/** Sets the page up for Showdown's battle room; undefined in a tab of its own. */
export function inRoom(): Room | undefined {
  if (!isRoomFrame(window)) return undefined
  showBar()
  const store = portStore('page')
  Object.assign(window, { irvAddon: addonOf(store, browserNow) })
  const watch = portWatch()
  const silence = roomSilence(gameSound(() => window.EJS_emulator))
  const { panels, back } = bar(silence)
  const { keys } = panels
  const file = gameFile(panels)
  const over = (ended: boolean) => {
    back.over(ended)
    file.look(ended)
  }
  const parts = [fitGame(), notes(watch.alone, over), silence] as const
  setInterval(() => {
    for (const part of parts) part.look()
  }, LOOK_MS)
  // The frame takes the keys on a press beside its buttons too, and on the tab key.
  window.addEventListener('focus', () => {
    if (document.activeElement === document.body) keys()
  })
  const port = connected(store, back, (word) => {
    if (word === 'focus') {
      window.focus()
      keys()
    } else silence.away(word === 'hidden')
  })
  void port.then(watch.came)
  const { came, picked, takeKept } = file
  return { ready: Promise.all([port, came]), picked, takeKept }
}
