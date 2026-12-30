// The frame with our live page in Showdown's battle room (#247): a box on the page's body that is
// put there once and never moves in the document, since a frame that moves loads anew and ends the
// game. It takes its place by `position: fixed` and hides by `visibility`, which leaves the page in
// it running as long as the box lies in the window: Chromium gives a frame of another site that
// stands outside it no animation frame, and Black 2's core then runs none either. So a hidden box
// stands in the window's corner, from its first moment on (#270). Until our page took its port
// (room-link.ts) the box holds a sentence in the frame's place, so the player sees neither a
// half-loaded page nor the browser's error page.

import {
  handPort,
  SHOWDOWNS_VIEW,
  type SizeWord,
  type StandWord,
  type ToPage,
  type ViewWord,
} from '../live/room-port'
import type { PortStore } from './port-store'
import { frameLink } from './room-link'
import type { FrameLink } from './room-link'
import { type Box, SCENE_WIDTH, type Size } from './room-place'

export interface FramePlace {
  readonly frame: Box
  /** The height at its top that lies above the room, out of sight. */
  readonly cut: number
}

/** What a frame tells. */
export interface FrameHeard {
  /** The page took its port, at each load. */
  readonly answered: () => void
  /** The page said nothing for its time, and the frame says so. */
  readonly silent: () => void
  /** The player pressed "Back to Showdown's view" in the page. */
  readonly back: () => void
  /** The player closes the game in the page, or goes back from a page that did not answer: the
   * frame goes. */
  readonly closed: () => void
  /** The page's game waits for the battle to begin, or no longer does; neither is known of a page
   * that just loaded. */
  readonly waits: (on: boolean | undefined) => void
  /** The page's next word on its screens answers a word of the add-on's on the buttons. */
  readonly answers: () => void
  /** The page says which of the game's screens it shows. */
  readonly view: (view: ViewWord) => void
  /** The page says where the player wants both screens. */
  readonly stand: (word: StandWord) => void
  /** The page says which size the player wants. */
  readonly size: (word: SizeWord) => void
}

/** The frame with our live page (room-frame.ts). */
export interface ViewFrame {
  /** There is no page that the browser would load, so the frame holds a sentence alone. */
  readonly pageless?: boolean | undefined
  /** Shows the frame there. */
  place(at: FramePlace): void
  /** Hides the frame, whose page runs on. With `size` it takes the size it will show at. */
  hide(size?: Size): void
  say(word: ToPage): void
  focused(): boolean
  focus(): void
  blur(): void
  /** The line around the frame: the game has the keys. */
  line(on: boolean): void
  remove(): void
}

/** What the page in the frame may use: its sound, full screen, a gamepad and a screen that stays on. */
const ALLOW = 'autoplay; fullscreen; gamepad; screen-wake-lock'

/** Our page is known over http alone, and Showdown's page came over https. */
export const NO_PAGE =
  "This Showdown page came over https, and the add-on knows the game's page over http alone. Install the add-on again from the page's https address, then reload this page."

export const silentLine = (game: string, page: string): string =>
  `The page with ${game} at ${new URL(page).origin} does not answer. Check that its server runs and that this browser opens that address, then try again. You can go on in Showdown's view.`

export interface FrameParts {
  readonly document: Document
  /** Our live page's address for the frame, or none that the browser would load. */
  readonly page: string | undefined
  readonly store: PortStore
}

/** The sentence in the frame's place and its buttons. */
function placeWords(document: Document, back: () => void) {
  const panel = document.createElement('div')
  panel.className = 'irv-words'
  const line = document.createElement('p')
  const button = (text: string, press: () => void) => {
    const made = document.createElement('button')
    made.type = 'button'
    made.textContent = text
    made.addEventListener('click', press)
    return made
  }
  let again: (() => void) | undefined
  const retry = button('Try again', () => again?.())
  const leave = button(SHOWDOWNS_VIEW, back)
  panel.append(line, retry, leave)
  return {
    panel,
    /** Shows `text` with "Try again" if `next` is given, and the way back unless it only waits. */
    say: (text: string, next?: () => void, waits = false) => {
      again = next
      line.textContent = text
      retry.hidden = next === undefined
      leave.hidden = waits
      panel.hidden = false
    },
    clear: () => {
      panel.hidden = true
    },
  }
}

type Words = ReturnType<typeof placeWords>

/** Our page's own frame and its port. */
interface PageFrame {
  readonly element: HTMLIFrameElement
  readonly link: FrameLink
  readonly answered: () => boolean
}

function pageFrame(
  { document, store }: FrameParts,
  page: string,
  { game, words, heard }: { game: string; words: Words; heard: FrameHeard },
): PageFrame {
  const element = document.createElement('iframe')
  element.allow = ALLOW
  element.title = game
  let answered = false
  const conceal = () => {
    answered = false
    element.style.visibility = 'hidden'
  }
  const link = frameLink({
    store,
    hand: (port) => {
      if (element.contentWindow) handPort(element.contentWindow, page, port)
    },
    heard: {
      answered: () => {
        answered = true
        element.style.visibility = 'inherit'
        words.clear()
        heard.answered()
      },
      silent: () => {
        conceal()
        words.say(silentLine(game, page), start)
        heard.silent()
      },
      back: heard.back,
      closed: heard.closed,
      waits: heard.waits,
      answers: heard.answers,
      view: heard.view,
      stand: heard.stand,
      size: heard.size,
    },
  })
  const start = () => {
    conceal()
    words.say(`Opening ${game}.`, undefined, true)
    link.wait()
    element.src = page
  }
  element.addEventListener('load', link.loaded)
  start()
  return { element, link, answered: () => answered }
}

/** The size of a frame that never had a place: Showdown's scene at its own size. */
const FIRST_SIZE: Size = { width: SCENE_WIDTH, height: 360 }

/** Puts `box` at `at`, whole or cut at its top. */
function lay(box: HTMLElement, at: Partial<Box>, cut = 0): void {
  for (const side of ['left', 'top', 'width', 'height'] as const) {
    if (at[side] !== undefined) box.style[side] = `${String(at[side])}px`
  }
  box.style.clipPath = cut > 0 ? `inset(${String(cut)}px 0 0 0)` : 'none'
}

/** Shows `box` at `at`. */
function show(box: HTMLElement, { frame, cut }: FramePlace): void {
  lay(box, frame, cut)
  box.style.visibility = 'visible'
  box.classList.toggle('irv-shown', true)
}

/** Hides `box` in the window's corner, which no size of the window takes out of it. */
function hide(box: HTMLElement, size?: Size): void {
  box.style.visibility = 'hidden'
  box.classList.toggle('irv-shown', false)
  lay(box, { ...(size && { width: size.width, height: size.height }), left: 0, top: 0 })
}

/** Opens the frame for `game`, out of sight until it gets its place. */
export function roomFrame(parts: FrameParts, game: string, heard: FrameHeard): ViewFrame {
  const { document } = parts
  const box = document.createElement('div')
  box.id = 'irv-room'
  hide(box, FIRST_SIZE)
  const words = placeWords(document, heard.closed)
  const frame =
    parts.page === undefined ? undefined : pageFrame(parts, parts.page, { game, words, heard })
  if (frame === undefined) words.say(NO_PAGE)
  else box.append(frame.element)
  box.append(words.panel)
  document.body.append(box)
  let last: string | undefined
  /** Runs `change` unless the last call was the same. */
  const once = (key: string, change: () => void) => {
    if (key === last) return
    last = key
    change()
  }
  return {
    pageless: frame === undefined,
    place: (at) => {
      once(JSON.stringify(at), () => {
        show(box, at)
      })
    },
    hide: (size) => {
      once(`hidden ${size ? JSON.stringify(size) : ''}`, () => {
        hide(box, size)
      })
    },
    say: (word) => frame?.link.say(word),
    focused: () => document.activeElement === frame?.element,
    focus: () => {
      if (frame?.answered() !== true) return
      frame.element.focus()
      frame.link.say('focus')
    },
    blur: () => frame?.element.blur(),
    line: (on) => {
      box.classList.toggle('irv-keys', on)
    },
    remove: () => {
      frame?.link.end()
      box.remove()
    },
  }
}
