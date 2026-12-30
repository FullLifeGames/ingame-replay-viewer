import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PORT_MS, sayWord } from '../live/room-port'
import { portStore } from './port-store'
import { NO_PAGE, roomFrame, silentLine } from './room-frame'
import { portsQuiet } from './testing'

const PAGE = 'http://192.0.2.10:5184/live/?in=showdown'

/** An element with the parts the frame touches. */
class FakeElement {
  id = ''
  textContent = ''
  title = ''
  allow = ''
  className = ''
  type = ''
  hidden = false
  readonly style: Record<string, string> = {}
  readonly children: FakeElement[] = []
  readonly navigations: string[] = []
  readonly handed: [unknown, string, MessagePort[]][] = []
  parent: FakeElement | undefined
  readonly contentWindow = {
    postMessage: (message: unknown, origin: string, ports: MessagePort[]) => {
      this.handed.push([message, origin, ports])
    },
  }
  readonly classList = {
    toggle: (name: string, on: boolean) => {
      const others = this.className.split(' ').filter((each) => each !== '' && each !== name)
      this.className = [...others, ...(on ? [name] : [])].join(' ')
    },
  }
  private readonly listeners: [string, () => void][] = []

  readonly tag: string
  private readonly document: FakeDocument

  constructor(tag: string, document: FakeDocument) {
    this.tag = tag
    this.document = document
  }

  set src(address: string) {
    this.navigations.push(address)
  }
  append(...children: FakeElement[]) {
    for (const child of children) {
      child.parent = this
      this.children.push(child)
    }
  }
  remove() {
    this.parent?.children.splice(this.parent.children.indexOf(this), 1)
  }
  addEventListener(type: string, listener: () => void) {
    this.listeners.push([type, listener])
  }
  fire(type: string) {
    for (const [name, listener] of this.listeners) if (name === type) listener()
  }
  focus() {
    this.document.activeElement = this
  }
  blur() {
    this.document.activeElement = undefined
  }
  all(): FakeElement[] {
    return [this, ...this.children.flatMap((child) => child.all())]
  }
}

class FakeDocument {
  activeElement: FakeElement | undefined
  readonly body = new FakeElement('body', this)
  createElement(tag: string) {
    return new FakeElement(tag, this)
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})

const ports: MessagePort[] = []

// An open port keeps vitest's worker alive.
afterEach(() => {
  vi.useRealTimers()
  for (const port of ports.splice(0)) port.close()
})

function opened({ page }: { page: string | undefined } = { page: PAGE }) {
  const document = new FakeDocument()
  const heard = {
    answered: vi.fn(),
    back: vi.fn(),
    closed: vi.fn(),
    waits: vi.fn(),
    answers: vi.fn(),
    view: vi.fn(),
    stand: vi.fn(),
    size: vi.fn(),
    silent: vi.fn(),
  }
  const store = portStore('showdown')
  const parts = { document: document as unknown as Document, page, store }
  const frame = roomFrame(parts, 'Black 2', heard)
  const [box] = document.body.children
  if (box === undefined) throw new Error('no frame hangs on the body')
  const find = (tag: string) => box.all().filter((each) => each.tag === tag)
  const [iframe] = find('iframe')
  /** The words in the frame's place, and its buttons. */
  const words = () => {
    const [line] = find('p')
    const buttons = find('button').filter(({ hidden }) => !hidden)
    return line?.parent?.hidden === true
      ? undefined
      : [line?.textContent, ...buttons.map(({ textContent }) => textContent)]
  }
  const click = (text: string) => {
    find('button')
      .find(({ textContent }) => textContent === text)
      ?.fire('click')
  }
  /** Our page in the frame loads and takes its port. */
  const answer = async () => {
    iframe?.fire('load')
    const port = iframe?.handed.at(-1)?.[2][0]
    if (port === undefined) throw new Error('no port came')
    ports.push(port)
    portStore('page').connect(port)
    await portsQuiet()
  }
  /** The page's word over the last port. */
  const tell = async (word: 'back' | 'close') => {
    const port = ports.at(-1)
    if (port === undefined) throw new Error('no port came')
    sayWord(port, word)
    await portsQuiet()
  }
  return { document, heard, frame, box, iframe, words, click, answer, tell }
}

const AT = { frame: { left: 10, top: 56, width: 640, height: 360 }, cut: 0 }

describe('the frame on the page', () => {
  it('loads our page with what the game needs, and hands the port to its origin alone', async () => {
    const { iframe, answer } = opened()
    expect(iframe?.navigations).toEqual([PAGE])
    expect(iframe?.allow).toBe('autoplay; fullscreen; gamepad; screen-wake-lock')
    expect(iframe?.handed).toHaveLength(0)
    await answer()
    expect(iframe?.handed.map(([, origin]) => origin)).toEqual(['http://192.0.2.10:5184'])
  })

  it('shows the page once it answers, and says until then that it opens', async () => {
    const { iframe, words, heard, answer } = opened()
    expect(iframe?.style.visibility).toBe('hidden')
    expect(words()).toEqual(['Opening Black 2.'])
    await answer()
    expect(iframe?.style.visibility).toBe('inherit')
    expect(words()).toBeUndefined()
    expect(heard.answered).toHaveBeenCalledOnce()
  })

  it('takes its place, cut at the room, and hides without one', () => {
    const { frame, box } = opened()
    frame.place(AT)
    expect(box.style).toMatchObject({
      visibility: 'visible',
      left: '10px',
      top: '56px',
      width: '640px',
      height: '360px',
      clipPath: 'none',
    })
    frame.place({ ...AT, cut: 40 })
    expect(box.style.clipPath).toBe('inset(40px 0 0 0)')
    frame.hide()
    expect(box.style).toMatchObject({ visibility: 'hidden', width: '640px', height: '360px' })
  })

  // Chromium gives a frame of another site outside the window no animation frame, so Black 2's core
  // would stand still (#270).
  it('stands in the window from its first moment on, and whenever it hides', () => {
    const { frame, box } = opened()
    const corner = { visibility: 'hidden', left: '0px', top: '0px', clipPath: 'none' }
    expect(box.style).toMatchObject({ ...corner, width: '640px', height: '360px' })
    frame.hide({ width: 700, height: 500 })
    expect(box.style).toMatchObject({ ...corner, width: '700px', height: '500px' })
    frame.place({ frame: { left: 900, top: -80, width: 640, height: 480 }, cut: 130 })
    frame.hide()
    expect(box.style).toMatchObject({ ...corner, width: '640px', height: '480px' })
  })

  it('comes back at the place it had', () => {
    const { frame, box } = opened()
    frame.place(AT)
    frame.hide()
    frame.place(AT)
    expect(box.style).toMatchObject({ visibility: 'visible', left: '10px', top: '56px' })
  })

  // Scene: the window changes its size while the frame makes way.
  it('takes a new size while it is hidden', () => {
    const { frame, box } = opened()
    frame.hide({ width: 640, height: 360 })
    frame.hide({ width: 500, height: 281 })
    expect(box.style).toMatchObject({ visibility: 'hidden', width: '500px', height: '281px' })
  })

  // Showdown's info box is hidden over a frame in sight alone (room-css.ts).
  it('says whether it is in sight', () => {
    const { frame, box } = opened()
    frame.place(AT)
    expect(box.className).toBe('irv-shown')
    frame.hide()
    expect(box.className).toBe('')
  })

  it('takes the keys only once the page is there, and shows the line', async () => {
    const { frame, box, document, iframe, answer } = opened()
    frame.focus()
    expect(frame.focused()).toBe(false)
    await answer()
    frame.focus()
    expect(document.activeElement).toBe(iframe)
    expect(frame.focused()).toBe(true)
    frame.line(true)
    expect(box.className).toBe('irv-keys')
    frame.blur()
    frame.line(false)
    expect([frame.focused(), box.className]).toEqual([false, ''])
  })

  it('goes from the page', () => {
    const { frame, document, words } = opened()
    frame.remove()
    expect(document.body.children).toHaveLength(0)
    vi.advanceTimersByTime(PORT_MS)
    expect(words()).toEqual(['Opening Black 2.'])
  })
})

describe('the page’s words', () => {
  it('pass the way back and the close on to the view', async () => {
    const { heard, answer, tell } = opened()
    await answer()
    await tell('back')
    expect([heard.back.mock.calls.length, heard.closed.mock.calls.length]).toEqual([1, 0])
    await tell('close')
    expect([heard.back.mock.calls.length, heard.closed.mock.calls.length]).toEqual([1, 1])
  })
})

describe('the sentence in the place of a page that is not there', () => {
  const SILENT = [silentLine('Black 2', PAGE), 'Try again', "Back to Showdown's view"]

  it('says what to do once the page stayed silent, and tries again at a press', async () => {
    const { iframe, words, click, answer, heard } = opened()
    vi.advanceTimersByTime(PORT_MS)
    expect(words()).toEqual(SILENT)
    expect(SILENT[0]).toContain('http://192.0.2.10:5184')
    click('Try again')
    expect(iframe?.navigations).toEqual([PAGE, PAGE])
    expect(words()).toEqual(['Opening Black 2.'])
    vi.advanceTimersByTime(PORT_MS)
    expect(words()).toEqual(SILENT)
    // A late answer still counts.
    await answer()
    expect(words()).toBeUndefined()
    click("Back to Showdown's view")
    expect(heard.closed).toHaveBeenCalledOnce()
  })

  // Scene: the player follows a link in the frame, or the frame reloads while the server is down.
  it('comes back when a later load stays silent', async () => {
    const { iframe, words, answer } = opened()
    await answer()
    iframe?.fire('load')
    ports.push(...(iframe?.handed.at(-1)?.[2] ?? []))
    vi.advanceTimersByTime(PORT_MS)
    expect(words()).toEqual(SILENT)
    expect(iframe?.style.visibility).toBe('hidden')
  })

  it('names the https address where the browser would refuse the frame', () => {
    const { iframe, words, heard, click } = opened({ page: undefined })
    expect(iframe).toBeUndefined()
    expect(words()).toEqual([NO_PAGE, "Back to Showdown's view"])
    vi.advanceTimersByTime(PORT_MS)
    expect(words()).toEqual([NO_PAGE, "Back to Showdown's view"])
    click("Back to Showdown's view")
    expect(heard.closed).toHaveBeenCalledOnce()
  })
})

describe('the add-on’s word of a frame that will not speak', () => {
  it('comes once the page stayed silent for its time', () => {
    const { heard } = opened()
    expect(heard.silent).not.toHaveBeenCalled()
    vi.advanceTimersByTime(PORT_MS)
    expect(heard.silent).toHaveBeenCalledOnce()
  })

  it('stands on a frame without a page that the browser would load', () => {
    expect(opened({ page: undefined }).frame.pageless).toBe(true)
    expect(opened().frame.pageless).toBe(false)
  })
})
