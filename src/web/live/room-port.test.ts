import { afterEach, describe, expect, it, vi } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { type Port, portStore } from '../addon/port-store'
import {
  handPort,
  hearWords,
  isRoomFrame,
  type PageFrame,
  ROOM_QUERY,
  sayWord,
  takePort,
  TO_PAGE,
  TO_SHOWDOWN,
} from './room-port'

const PAGE = 'https://viewer.example.org'

const open: MessageChannel[] = []

function channel(): MessageChannel {
  const made = new MessageChannel()
  open.push(made)
  return made
}

// An open port keeps vitest's worker alive.
afterEach(() => {
  for (const { port1, port2 } of open.splice(0)) {
    port1.close()
    port2.close()
  }
})

/** Our page's window in a frame, with the messages a spec posts to it by hand. */
function framed() {
  const parent = {}
  const listeners = new Set<Parameters<PageFrame['addEventListener']>[1]>()
  const win: PageFrame = {
    parent,
    location: { search: `?${ROOM_QUERY}` },
    addEventListener: (_, listener) => listeners.add(listener),
    removeEventListener: (_, listener) => listeners.delete(listener),
  }
  const post = (source: unknown, data: unknown, ports: MessagePort[]) => {
    for (const listener of [...listeners]) listener({ source, data, ports })
  }
  return { win, parent, post }
}

/** The word the add-on posts with the port, as it leaves `handPort`. */
function handed(port: MessagePort) {
  const postMessage = vi.fn<(message: unknown, origin: string, transfer: MessagePort[]) => void>()
  handPort({ postMessage }, `${PAGE}/live/?${ROOM_QUERY}`, port)
  const [message, origin, transfer] = postMessage.mock.calls[0] ?? []
  return { message, origin, transfer }
}

describe('the hand-over of the port', () => {
  it("goes to our page's origin alone", () => {
    const { port2 } = channel()
    expect(handed(port2)).toMatchObject({ origin: PAGE, transfer: [port2] })
  })

  it('reaches the page from its parent', () => {
    const { win, parent, post } = framed()
    const take = vi.fn<(port: Port) => void>()
    takePort(win, take)
    const { port2 } = channel()
    post(parent, handed(port2).message, [port2])
    expect(take).toHaveBeenCalledExactlyOnceWith(port2)
  })

  // Scene: another frame in Showdown's page, or a window it opened, posts a port of its own.
  it('is refused from any other window, and the parent may still hand its own', () => {
    const { win, parent, post } = framed()
    const take = vi.fn<(port: Port) => void>()
    takePort(win, take)
    const [foreign, own] = [channel().port2, channel().port2]
    post({}, handed(foreign).message, [foreign])
    post(null, handed(foreign).message, [foreign])
    expect(take).not.toHaveBeenCalled()
    post(parent, handed(own).message, [own])
    expect(take).toHaveBeenCalledExactlyOnceWith(own)
  })

  it('is taken once: a second port is refused', () => {
    const { win, parent, post } = framed()
    const take = vi.fn<(port: Port) => void>()
    takePort(win, take)
    const [first, second] = [channel().port2, channel().port2]
    post(parent, handed(first).message, [first])
    post(parent, handed(second).message, [second])
    expect(take).toHaveBeenCalledExactlyOnceWith(first)
  })

  it("passes over the parent's other messages", () => {
    const { win, parent, post } = framed()
    const take = vi.fn<(port: Port) => void>()
    takePort(win, take)
    const { port2 } = channel()
    post(parent, 'hello', [port2])
    post(parent, handed(port2).message, [])
    expect(take).not.toHaveBeenCalled()
    post(parent, handed(port2).message, [port2])
    expect(take).toHaveBeenCalledOnce()
  })
})

describe('the page in the battle room', () => {
  it('is one in a frame, at the address of the room', () => {
    const { win } = framed()
    expect(isRoomFrame(win)).toBe(true)
  })

  it('is none in a tab of its own, nor in a frame without the address', () => {
    const tab = { location: { search: `?${ROOM_QUERY}` }, parent: undefined as unknown }
    tab.parent = tab
    expect(isRoomFrame(tab as unknown as PageFrame)).toBe(false)
    const { win } = framed()
    expect(isRoomFrame({ ...win, location: { search: '?live=1' } })).toBe(false)
  })
})

describe('the words both ends say', () => {
  it('pass over the port beside the store, and neither reads the other', async () => {
    const { port1, port2 } = channel()
    const page = portStore('page')
    const showdown = portStore('showdown')
    const atPage: string[] = []
    const atShowdown: string[] = []
    hearWords(port1, TO_SHOWDOWN, (word) => atShowdown.push(word))
    hearWords(port2, TO_PAGE, (word) => atPage.push(word))
    showdown.connect(port1)
    page.connect(port2)
    for (const word of TO_PAGE) sayWord(port1, word)
    for (const word of TO_SHOWDOWN) sayWord(port2, word)
    const wanted = { version: RELAY_VERSION, at: 1 }
    page.set(RELAY_KEYS.wanted, wanted)
    await vi.waitFor(() => {
      expect(showdown.get(RELAY_KEYS.wanted)).toEqual(wanted)
      expect(atPage).toEqual([
        'shown',
        'hidden',
        'focus',
        'ended',
        'under',
        'inside',
        'beside',
        'over',
        'grown',
        'grows',
        'fixed',
      ])
    })
    expect(atShowdown).toEqual([
      'back',
      'close',
      'waiting',
      'show',
      'under',
      'inside',
      'top',
      'both',
      'side',
      'stacked',
      'auto',
      'larger',
      'smaller',
    ])
  })

  it('leave out a word of the other direction and one of no meaning', async () => {
    const { port1, port2 } = channel()
    const heard: string[] = []
    hearWords(port2, TO_PAGE, (word) => heard.push(word))
    port2.start()
    port1.postMessage({ room: 'back' })
    port1.postMessage({ room: 7 })
    port1.postMessage(null)
    port1.postMessage('focus')
    sayWord(port1, 'focus')
    await vi.waitFor(() => {
      expect(heard).toEqual(['focus'])
    })
  })

  // Scene: the page is newer than the installed add-on, which knows two words alone.
  it('leave out a word that the other end’s build does not know', async () => {
    const { port1, port2 } = channel()
    const heard: string[] = []
    hearWords(port2, ['back', 'close'], (word) => heard.push(word))
    port2.start()
    sayWord(port1, 'waiting')
    sayWord(port1, 'show')
    sayWord(port1, 'top')
    sayWord(port1, 'back')
    await vi.waitFor(() => {
      expect(heard).toEqual(['back'])
    })
  })

  // Scene: the add-on is newer than the page server's page.
  it('leave out where the buttons stand at a page that does not know it', async () => {
    const { port1, port2 } = channel()
    const heard: string[] = []
    hearWords(port2, ['shown', 'hidden', 'focus'], (word) => heard.push(word))
    port2.start()
    sayWord(port1, 'under')
    sayWord(port1, 'inside')
    sayWord(port1, 'shown')
    await vi.waitFor(() => {
      expect(heard).toEqual(['shown'])
    })
  })
})
