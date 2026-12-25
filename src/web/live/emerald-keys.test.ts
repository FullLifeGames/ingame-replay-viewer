import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { KEY } from '../wasm/keys'
import { createShared, heldKeys, writeStatus } from '../wasm/protocol'
import type { Run } from '../wasm/run'
import { wireKeys } from './emerald-keys'
import { HOLD_FRAMES, keyHolder } from './keys'

// The window, the document and the run are fakes: event targets, and a control block the spec reads.

class FakeElement extends EventTarget {}

const page = { window: new EventTarget(), document: new EventTarget() }

beforeEach(() => {
  page.window = new EventTarget()
  page.document = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  vi.stubGlobal('window', page.window)
  vi.stubGlobal('document', page.document)
  vi.stubGlobal('HTMLElement', FakeElement)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

function wired(mine?: (target: EventTarget | null) => boolean) {
  const control = new Int32Array(createShared(16).control)
  const run = { control, failure: undefined as string | undefined }
  const holder = keyHolder()
  const release = wireKeys(holder, () => run as Run, mine)
  /** Sends a key event; whether the page kept it from the browser. */
  const key = (type: 'keydown' | 'keyup', code = 'KeyX'): boolean => {
    const event = Object.assign(new Event(type, { cancelable: true }), { code, repeat: false })
    page.window.dispatchEvent(event)
    return event.defaultPrevented
  }
  return { control, run, holder, release, key, held: () => heldKeys(control) }
}

const finished = (control: Int32Array) => {
  writeStatus(control, 9, { done: 1, total: 1, turn: 1, error: 0, finished: true, playing: false })
}

describe('the Emerald page’s keyboard', () => {
  it('writes a key’s bit into the run and keeps the key from the browser', () => {
    const { key, held } = wired()
    expect(key('keydown')).toBe(true)
    expect(held()).toBe(KEY.A)
  })

  it.each<[string, () => void]>([
    ['the window loses the keyboard', () => page.window.dispatchEvent(new Event('blur'))],
    [
      'the tab hides',
      () => {
        Object.assign(page.document, { visibilityState: 'hidden' })
        page.document.dispatchEvent(new Event('visibilitychange'))
      },
    ],
  ])('lets every key go when %s', (_, leave) => {
    const { key, held, holder } = wired()
    key('keydown', 'KeyX')
    key('keydown', 'ArrowDown')
    expect(held()).toBe(KEY.A | KEY.DOWN)
    leave()
    expect(held()).toBe(0)
    expect(holder.bits(0)).toBe(0)
  })

  it('keeps the keys when the tab comes back into view', () => {
    const { key, held } = wired()
    key('keydown')
    page.document.dispatchEvent(new Event('visibilitychange'))
    expect(held()).toBe(KEY.A)
  })

  it('lets every key go for a new battle', () => {
    const { key, held, release } = wired()
    key('keydown')
    release()
    expect(held()).toBe(0)
  })

  it('holds a tap until the page’s frames for it are over', () => {
    const { key, held, holder } = wired()
    key('keydown')
    key('keyup')
    expect(held()).toBe(KEY.A)
    expect(holder.bits(HOLD_FRAMES)).toBe(0)
  })

  it('takes no key once the run failed', () => {
    const { run, key, held } = wired()
    run.failure = 'The game stopped: for the spec'
    expect(key('keydown')).toBe(false)
    expect(held()).toBe(0)
  })

  it('takes no key once the game finished', () => {
    const { control, key, held } = wired()
    finished(control)
    expect(key('keydown')).toBe(false)
    expect(held()).toBe(0)
  })

  // Scene: the focus stands on a button of the bar in Showdown's battle room (#248).
  it('takes a key only where the page says it is the game’s, and lets it go anywhere', () => {
    const place = { game: true }
    const { key, held } = wired(() => place.game)
    expect(key('keydown', 'ArrowDown')).toBe(true)
    place.game = false
    expect(key('keydown', 'Enter')).toBe(false)
    expect(held()).toBe(KEY.DOWN)
    key('keyup', 'ArrowDown')
    expect(key('keydown', 'ArrowDown')).toBe(false)
  })
})
