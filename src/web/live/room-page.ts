// A game's live page in a frame in Showdown's battle room (#247, #248), without the game: its page
// gives that as a `GameInRoom`. The add-on hands the page a port (room-port.ts), and the page makes
// `window.irvAddon` from it, so the rest of the page joins and plays as in a tab of its own. It
// shows a bar and the game alone (room-html.ts, room.css): the live lines, the way back to
// Showdown's view, or the close once nothing is left to play, the list of what the game does not
// show (room-list.ts), the sound and full screen (room-bar.ts). A game of two screens can show its
// top one alone there (room-views.ts), and the frame can stand larger (room-size.ts). It tells the
// add-on when its game waits for the battle (room-waits.ts). The browser keeps the picked game file
// for the next battle (room-kept.ts). It may keep no Web Locks, no `crypto.subtle` and no wake lock
// here: a frame in a page over plain http is no secure context. Nothing in this module needs one.
//
// The page itself holds #stage with the list #beside in it, the file input #dump and the line
// #status.
import './room.css'

import { hasEnded } from '../../live/battle.ts'
import { RELAY_KEYS, storedBattle } from '../../live/relay.ts'
import { addonOf } from '../addon/page.ts'
import { type Port, portStore, type PortStore } from '../addon/port-store.ts'
import { indexedBox, keptFile } from '../kept-file.ts'
import type { KeptRow } from '../kept-name.ts'
import { element } from '../practice/elements.ts'
import { wayBack, wireFullScreen, wireKept, wireSound } from './room-bar.ts'
import { roomHtml } from './room-html.ts'
import { type FileWord, roomKept } from './room-kept.ts'
import { roomList } from './room-list.ts'
import { layBar } from './room-narrow.ts'
import type { Note } from './room-note.ts'
import { roomPanels, type RoomPanels } from './room-panel.ts'
import { roomSize } from './room-size.ts'
import { type GameViews, roomViews } from './room-views.ts'
import { waitWord } from './room-waits.ts'
import {
  hearWords,
  isButtons,
  isGrowth,
  isStand,
  isRoomFrame,
  PORT_MS,
  takePort,
  TO_PAGE,
  type ToPage,
} from './room-port.ts'
import { type RoomSilence, roomSilence, type Sound } from './room-silence.ts'

// A game's page may replace `Date.now` with the game's clock after its imports ran. The Showdown
// tab compares the time of the join with its own.
const browserNow = Date.now.bind(Date)

const LOOK_MS = 500

/** What a look at the game finds. */
interface Found {
  /** The sentence for the game's place, if any. */
  readonly note: Note | undefined
  /** The game is over: it ended or stopped, or it never started. The bar offers to close it. */
  readonly over: boolean
}

/** A game, as the room's page needs it. */
export interface GameInRoom {
  readonly name: string
  /** The game's row in the browser's store of game files. */
  readonly keptAs: string
  /** The sentence above the button that picks the game file. */
  readonly pickLine: string
  /** The address of the page's licences. */
  readonly licences: string
  /** The ids of the page's live lines, which the bar takes in this order. */
  readonly lines: readonly string[]
  /** The check of a picked file, for the kept one. */
  passes(file: File): Promise<boolean>
  /** What becomes of the game file, for a game that keeps something beside it (#273). */
  file?(is: FileWord): void
  started(): boolean
  /** The game shows the battle as it is now, for one that catches up first; else its start does. */
  stands?(): boolean
  /** The game has taken the battle and still loads: it plays the battle out, its end too. */
  takes?(): boolean
  /** The game is on its way to a later turn, out of sight (#260). */
  catchesUp?(): boolean
  /** Gives the keys to the game. */
  focus(): void
  readonly sound: Sound
  /** One look at the game; `alone` once the add-on let its time pass without a port. */
  look(alone: boolean): Found
  /** The press that a note of the kind `sound` asks for. */
  wake(): void
  /** Fits the picture into #stage, once the bar stands; what it returns looks again. While
   * `grown` says so, the frame stands larger, and the fit goes by its rule (#268). */
  fit(grown: () => boolean): { look(): void }
  /** The frame went out of sight, or came back. A game that hears its pads by itself shuts them. */
  away?(on: boolean): void
  /** The two views of a game with two screens; none for a game with one. */
  readonly views?: GameViews | undefined
}

export interface Room {
  /** Resolves once the add-on's port and the game file are there: the page joins then. */
  readonly ready: Promise<unknown>
  /** The page plays with `file`: the game takes the prompt's place, and the browser keeps it. */
  readonly picked: (file: File) => void
  /** Takes the kept game file through `use`, the way of a picked one, or shows the prompt. */
  readonly takeKept: (use: (file: File) => Promise<void>) => void
  /** Whether a panel of the bar is open: it has the keys then. */
  readonly panelOpen: () => boolean
  /** Opens a panel of the game's own from its button, beside those of the bar (#273). */
  readonly addPanel: RoomPanels['add']
  /** The row beside the kept game file, which goes with it (#273). */
  readonly beside: KeptRow
}

const PAGE = 'the page in the battle room'
const box = (id: string) => element(PAGE, id, HTMLElement)
const button = (id: string) => element(PAGE, id, HTMLButtonElement)

/** Gives the keys to the game, or to the prompt's button before there is a game. */
function focusGame(game: GameInRoom): void {
  if (!box('room-pick').hidden) button('room-file').focus()
  else game.focus()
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

/** The room's file: the kept one, or the one picked at the prompt. `came` resolves with it. `asks`
 * runs once the page asks for the file, or says why it does not take the kept one. */
function gameFile(game: GameInRoom, panels: RoomPanels, asks: () => void) {
  const prompt = filePrompt()
  const panel = wireKept(panels, () => void kept.forget())
  const store = keptFile(indexedBox(), game.keptAs, (file) => game.passes(file))
  const kept = roomKept(store, panel, game.name, (is) => game.file?.(is))
  let arrived: () => void = () => undefined
  const came = new Promise<void>((resolve) => {
    arrived = resolve
  })
  return {
    came,
    beside: {
      read: () => store.pictures.read(),
      write: (value: unknown) => store.pictures.write(value),
    },
    picked: (file: File) => {
      prompt.taken()
      kept.picked(file)
      arrived()
    },
    takeKept: (use: (file: File) => Promise<void>) => {
      const taking = (file: File) =>
        use(file).catch((error: unknown) => {
          asks()
          throw error
        })
      void kept.start(taking, () => {
        prompt.ask()
        asks()
      })
    },
    look: (over: boolean) => {
      kept.look(game.started(), over)
    },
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

/** Whether a press on the page lets a browser play sound by now. A click does, and most keys do;
 * Escape and a bare modifier leave the page as it was. A browser that does not tell counts each. */
function activated(): boolean {
  const { userActivation } = navigator as Partial<Navigator>
  return userActivation?.hasBeenActive ?? true
}

/** Keeps the note up to date, and takes a click or a key as the press the sound waits for. `keys`
 * gives the focus on, but not away from a button, whose own key it was. Each look hands what it
 * found to `seen`. */
function notes(
  game: GameInRoom,
  alone: () => boolean,
  keys: () => void,
  seen: (found: Found) => void,
): { look: () => void } {
  const note = box('room-note')
  const wake = ({ target }: Event) => {
    if (note.dataset.kind !== 'sound' || !activated()) return
    showNote(undefined)
    game.wake()
    if (!(target instanceof HTMLButtonElement)) keys()
  }
  note.addEventListener('click', wake)
  window.addEventListener('keydown', wake)
  return {
    look: () => {
      const found = game.look(alone())
      showNote(found.note)
      seen(found)
    },
  }
}

/** The compact view: the bar with the live lines, and the game under it. */
function showBar(game: GameInRoom): void {
  const { bar, stage } = roomHtml(game)
  document.body.insertAdjacentHTML('afterbegin', bar)
  box('beside').insertAdjacentHTML('beforebegin', stage)
  document.documentElement.classList.add('in-room')
  layBar(document.documentElement, document.documentElement.clientWidth, 'above')
  box('room-bar').hidden = false
  box('room-lines').append(...game.lines.map(box))
}

/** Connects `store` to the add-on once it hands its port, and with it the parts that speak. */
function connected(
  store: PortStore,
  parts: readonly { connect(port: Port): void }[],
  heard: (word: ToPage) => void,
): Promise<void> {
  return new Promise((resolve) => {
    takePort(window, (port) => {
      hearWords(port, TO_PAGE, heard)
      store.connect(port)
      for (const part of parts) part.connect(port)
      resolve()
    })
  })
}

/** The bar's buttons; `keys` gives the keys to the open panel, else to the game. */
function bar(game: GameInRoom, silence: RoomSilence) {
  const panels = roomPanels(() => {
    focusGame(game)
  })
  const { keys } = panels
  roomList(panels)
  const sound = wireSound(silence, () => game.sound.silent?.(), keys)
  wireFullScreen(keys)
  return { panels, sound, back: wayBack(keys) }
}

/** Whether the battle has ended (#260). Each value of the tab's store is read as it comes, since the
 * page's own join lets the battle go at its end and empties the store. Before the page has joined
 * the store holds nothing, and the add-on says it with a word (`heard`). */
function battleEnd(store: PortStore): { heard: () => void; came: () => boolean } {
  let ended = false
  store.listen(RELAY_KEYS.battle, (value) => {
    const battle = storedBattle(value)
    if (battle !== undefined) ended = hasEnded(battle.messages.join('\n'))
  })
  return {
    heard: () => {
      ended = true
    },
    came: () => ended,
  }
}

/** Whether the bar offers to close the game. A game that has taken the battle plays its end in its
 * own time. One that catches up with a battle that is over would take over a minute to get there, so
 * the close is offered at once, and stays while the game plays the end. */
function closing(game: GameInRoom, ended: () => boolean): (over: boolean) => boolean {
  let onTheWay = false
  return (over) => {
    if (!ended()) return over
    onTheWay ||= game.catchesUp?.() === true
    const plays = game.started() || game.takes?.() === true
    return over || onTheWay || !plays
  }
}

/** Sets the page of `game` up for Showdown's battle room; undefined in a tab of its own. */
export function roomPage(game: GameInRoom): Room | undefined {
  if (!isRoomFrame(window)) return undefined
  showBar(game)
  const store = portStore('page')
  const end = battleEnd(store)
  Object.assign(window, { irvAddon: addonOf(store, browserNow) })
  const watch = portWatch()
  const silence = roomSilence(game.sound)
  const { panels, sound, back } = bar(game, silence)
  const { keys } = panels
  const views = roomViews(game.views, keys)
  const size = roomSize(keys)
  const waits = waitWord(() => game.stands?.() ?? game.started())
  const file = gameFile(game, panels, waits.asks)
  const closes = closing(game, end.came)
  const seen = (found: Found) => {
    back.over(closes(found.over))
    file.look(found.over)
    waits.look(found)
  }
  const parts = [
    game.fit(size.grown),
    notes(game, watch.alone, keys, seen),
    silence,
    sound,
  ] as const
  setInterval(() => {
    for (const part of parts) part.look()
  }, LOOK_MS)
  // The frame takes the keys on a press beside its buttons too, and on the tab key.
  window.addEventListener('focus', () => {
    if (document.activeElement === document.body) keys()
  })
  const port = connected(store, [size, back, waits, views], (word) => {
    if (word === 'focus') {
      window.focus()
      keys()
    } else if (word === 'ended') end.heard()
    else if (isButtons(word) || isStand(word)) views.heard(word)
    else if (isGrowth(word)) size.heard(word)
    else {
      game.away?.(word === 'hidden')
      silence.away(word === 'hidden')
    }
  })
  void port.then(watch.came)
  const { came, takeKept, beside } = file
  const picked = (chosen: File) => {
    waits.file()
    file.picked(chosen)
  }
  const ready = Promise.all([port, came])
  return { ready, picked, takeKept, panelOpen: panels.open, addPanel: panels.add, beside }
}
