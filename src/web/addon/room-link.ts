// The add-on's end of the port to our live page in the battle room's frame (#247). At each load of
// the frame a new `MessageChannel`: the words are heard first, then the tab's store connects, which
// starts the port, and then the page gets the other end. The page connects its own store at once, so
// its first message says that it is there. A frame that says nothing for PORT_MS is silent: the page
// server is down, the browser refused the frame, or the page took no port.

import {
  hearWords,
  isButtons,
  isSizeWord,
  isStandWord,
  isView,
  PORT_MS,
  sayWord,
  type SizeWord,
  TO_SHOWDOWN,
  type ToPage,
  type StandWord,
  type ViewWord,
} from '../live/room-port'
import type { PortStore } from './port-store'

export interface LinkParts {
  readonly store: PortStore
  /** Hands the page's end of a new channel to the frame. */
  readonly hand: (port: MessagePort) => void
  readonly heard: {
    /** The page took the port, at each load. */
    readonly answered: () => void
    /** The page said nothing for PORT_MS. */
    readonly silent: () => void
    /** The player pressed "Back to Showdown's view". */
    readonly back: () => void
    /** The player pressed "Close the game". */
    readonly closed: () => void
    /** The page's game waits for the battle to begin, or no longer does; neither is known of a page
     * that just loaded and has said nothing. */
    readonly waits: (on: boolean | undefined) => void
    /** The page's next word on its screens answers where the buttons stand (#270). */
    readonly answers: () => void
    /** The page says which of the game's screens it shows (#257). */
    readonly view: (view: ViewWord) => void
    /** The page says where the player wants both screens. */
    readonly stand: (word: StandWord) => void
    /** The page says which size the player wants (#268). */
    readonly size: (word: SizeWord) => void
  }
}

export interface FrameLink {
  /** The frame loaded, for the first time or anew. */
  readonly loaded: () => void
  /** Says `word` to the page, once it answered. */
  readonly say: (word: ToPage) => void
  /** The time for the page's answer starts anew. */
  readonly wait: () => void
  /** The frame is gone: nothing is heard any more. */
  readonly end: () => void
}

export function frameLink({ store, hand, heard }: LinkParts): FrameLink {
  let port: MessagePort | undefined
  let answered = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const wait = () => {
    clearTimeout(timer)
    answered = false
    timer = setTimeout(() => {
      heard.silent()
    }, PORT_MS)
  }
  const loaded = () => {
    wait()
    heard.waits(undefined)
    const { port1, port2 } = new MessageChannel()
    port = port1
    port1.addEventListener('message', () => {
      if (answered || port !== port1) return
      answered = true
      clearTimeout(timer)
      heard.answered()
    })
    hearWords(port1, TO_SHOWDOWN, (word) => {
      if (port !== port1) return
      if (word === 'back') heard.back()
      else if (word === 'close') heard.closed()
      else if (isButtons(word)) heard.answers()
      else if (isView(word)) heard.view(word)
      else if (isStandWord(word)) heard.stand(word)
      else if (isSizeWord(word)) heard.size(word)
      else heard.waits(word === 'waiting')
    })
    store.connect(port1)
    hand(port2)
  }
  wait()
  return {
    loaded,
    wait,
    say: (word) => {
      if (answered && port !== undefined) sayWord(port, word)
    },
    end: () => {
      clearTimeout(timer)
      port = undefined
      store.disconnect()
    },
  }
}
