// A page for the room's specs, which run in Node without a DOM: the elements that a game's page
// holds, those that the room's markup brings (room-html.ts), and the frame's window. It knows as
// much of an element as the room's modules touch.
import { vi } from 'vitest'

import type { Port } from '../addon/port-store'
import { ROOM_QUERY } from './room-port'

class FakeElement extends EventTarget {
  readonly id: string
  hidden = false
  disabled = false
  inert = false
  title = ''
  textContent = ''
  tabIndex = 0
  clientWidth = 0
  clientHeight = 0
  readonly style: Record<string, string> = {}
  readonly dataset: Record<string, string> = {}
  readonly attributes = new Map<string, string>()
  readonly classes = new Set<string>()
  readonly children: FakeElement[] = []
  readonly classList = {
    add: (name: string) => this.classes.add(name),
    toggle: (name: string, on: boolean) => {
      if (on) this.classes.add(name)
      else this.classes.delete(name)
    },
  }
  /** The `<p>` of a note. */
  readonly line = { textContent: '' }

  constructor(id: string) {
    super()
    this.id = id
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }
  append(...children: FakeElement[]) {
    this.children.push(...children)
  }
  closest(selector: string) {
    return selector.split(', ').includes(`#${this.id}`) ? this : null
  }
  querySelector(selector: string) {
    return selector === 'p' ? this.line : null
  }
  focus() {
    page.focused = this.id
    Object.assign(document, { activeElement: this })
  }
  click() {
    this.dispatchEvent(new Event('click'))
  }
  insertAdjacentHTML(place: string, html: string) {
    page.inserted.push({ place: `${place} ${this.id}`, html })
    for (const [tag, name = '', id = ''] of html.matchAll(/<(\w+)[^>]*?\sid="([^"]+)"[^>]*>/g)) {
      const made = add(id, name === 'button' ? FakeButton : FakeElement)
      made.hidden = /\shidden[\s>]/.test(tag)
      made.disabled = /\sdisabled[\s>]/.test(tag)
    }
  }
}
class FakeButton extends FakeElement {}
class FakeInput extends FakeElement {}

class FakeWindow extends EventTarget {
  readonly location: { search: string }
  readonly parent: unknown
  constructor(framed: boolean) {
    super()
    this.location = { search: framed ? `?${ROOM_QUERY}` : '' }
    this.parent = framed ? {} : this
  }
  focus() {
    page.focused = 'window'
  }
}

const page = {
  elements: new Map<string, FakeElement>(),
  inserted: [] as { place: string; html: string }[],
  focused: '',
}

/** The page's full screen, and who listens to its change. */
const screen = { full: false, turned: new Set<() => void>() }

function setFull(full: boolean): void {
  screen.full = full
  for (const listener of screen.turned) listener()
}

function add(id: string, type: typeof FakeElement = FakeElement): FakeElement {
  if (page.elements.has(id)) throw new Error(`the page holds #${id} twice`)
  const made = new type(id)
  page.elements.set(id, made)
  return made
}

/** The root element's way into full screen. */
const fakeRequest = (root: FakeElement) =>
  Object.assign(root, {
    requestFullscreen: () => {
      setFull(true)
      return Promise.resolve()
    },
  })

/** The document's own words on its full screen, over the root element. */
const fakeScreen = (root: FakeElement) => ({
  get fullscreenElement() {
    return screen.full ? root : null
  },
  // Like a browser's, it answers a call on the document alone, and refuses outside full screen.
  exitFullscreen(this: unknown) {
    if (this !== document || !screen.full) return Promise.reject(new TypeError('no full screen'))
    setFull(false)
    return Promise.resolve()
  },
  addEventListener: (type: string, listener: () => void) => {
    if (type === 'fullscreenchange') screen.turned.add(listener)
  },
})

/** Presses the mouse at `id` in the stage. */
function keepsFocus(id: string): boolean {
  const press = new Event('mousedown', { cancelable: true })
  Object.defineProperty(press, 'target', { value: page.elements.get(id) })
  page.elements.get('stage')?.dispatchEvent(press)
  return press.defaultPrevented
}

/** The add-on's port, as the page holds it: `say` is the add-on's word, `heard` the page's. */
function addonPort() {
  const listeners = new Set<(event: { readonly data: unknown }) => void>()
  const heard: unknown[] = []
  const port: Port = {
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
    postMessage: (message) => heard.push(message),
    start: () => undefined,
    close: () => undefined,
  }
  /** A message of the add-on, such as an entry of its store. */
  const tell = (data: unknown) => {
    for (const listener of listeners) listener({ data })
  }
  const say = (room: string) => {
    tell({ room })
  }
  return { port, heard, say, tell }
}

/** Puts a page with `own` elements beside those each game's page has into the globals; `framed`
 * for a page in the battle room. The spec takes the globals away again. */
export function fakePage(framed: boolean, own: readonly string[]) {
  page.elements.clear()
  page.inserted.length = 0
  page.focused = ''
  screen.full = false
  screen.turned.clear()
  const [body, root] = [new FakeElement('body'), new FakeElement('html')]
  const properties = new Map<string, string>()
  for (const id of ['stage', 'beside', 'status', ...own]) add(id)
  add('dump', FakeInput)
  const win = new FakeWindow(framed)
  vi.stubGlobal('window', win)
  vi.stubGlobal('HTMLElement', FakeElement)
  vi.stubGlobal('HTMLButtonElement', FakeButton)
  vi.stubGlobal('HTMLInputElement', FakeInput)
  vi.stubGlobal(
    'MutationObserver',
    class {
      observe = () => undefined
    },
  )
  const fields = {
    body,
    activeElement: body,
    hasFocus: () => true,
    documentElement: Object.assign(fakeRequest(root), {
      style: { setProperty: (name: string, value: string) => properties.set(name, value) },
    }),
    fullscreenEnabled: true,
    getElementById: (id: string) => page.elements.get(id) ?? null,
  }
  vi.stubGlobal('document', Object.assign(fakeScreen(root), fields))
  return {
    body,
    root,
    properties,
    inserted: page.inserted,
    focused: () => page.focused,
    get: (id: string) => {
      const found = page.elements.get(id)
      if (found === undefined) throw new Error(`the page holds no #${id}`)
      return found
    },
    has: (id: string) => page.elements.has(id),
    /** A key goes down while `on` has the focus, else the body. */
    key: (on?: string) => {
      const target = on === undefined ? body : page.elements.get(on)
      win.dispatchEvent(Object.defineProperty(new Event('keydown'), 'target', { value: target }))
    },
    /** The page goes to full screen or leaves it. */
    fullScreen: setFull,
    /** Whether a press of the mouse at `id` in the stage keeps the browser from moving the focus. */
    keepsFocus,
    /** The add-on hands the page its port. */
    connect: () => {
      const { port, heard, say, tell } = addonPort()
      const message = { source: win.parent, data: 'irv-room-port', ports: [port] }
      win.dispatchEvent(Object.assign(new Event('message'), message))
      return { heard, say, tell }
    },
  }
}
