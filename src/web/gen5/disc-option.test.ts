import { describe, expect, it } from 'vitest'

import { DISC_KEY, discOption, type OptionStore, wireDiscBox } from './disc-option'

/** A store like the browser's localStorage, kept in a map. */
function mapStore(): OptionStore & { items: Map<string, string> } {
  const items = new Map<string, string>()
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value)
    },
  }
}

/** A browser that refuses its storage, as a private window or a blocked site may. */
const refused = (): OptionStore => {
  throw new Error('SecurityError: the storage is disabled')
}

/** A checkbox as the page wires it, with the listener the spec can fire. */
function fakeBox() {
  const box = {
    checked: false,
    listener: undefined as (() => void) | undefined,
    addEventListener: (_type: 'change', listener: () => void) => {
      box.listener = listener
    },
  }
  return box
}

// Scene: the visitor ticks "Hide the pale disc" once, and every later replay or battle in this
// browser plays the film sets without it (#182).
describe('discOption', () => {
  it('draws the disc unless the visitor asked to hide it', () => {
    expect(discOption(mapStore).read()).toBe('shown')
  })

  it('keeps the choice under one key and reads it at each start', () => {
    const store = mapStore()
    const option = discOption(() => store)
    expect(option.set('hidden')).toBe(true)
    expect([...store.items]).toEqual([[DISC_KEY, 'hidden']])
    expect(discOption(() => store).read()).toBe('hidden')
    store.items.set(DISC_KEY, 'shown')
    expect(option.read()).toBe('shown')
  })

  it('reads anything but the hide as the disc drawn', () => {
    const store = mapStore()
    store.items.set(DISC_KEY, 'yes')
    expect(discOption(() => store).read()).toBe('shown')
  })

  // Scene: the browser refuses its storage; the tick holds while the page stays open.
  it('keeps the choice for this page when the browser refuses its storage', () => {
    const option = discOption(refused)
    expect(option.read()).toBe('shown')
    expect(option.set('hidden')).toBe(false)
    expect(option.read()).toBe('hidden')
  })

  it('keeps the choice for this page when the browser refuses a write alone', () => {
    const store = { ...mapStore(), setItem: () => refused() }
    const option = discOption(() => store)
    expect(option.set('hidden')).toBe(false)
    expect(option.read()).toBe('hidden')
  })
})

describe('wireDiscBox', () => {
  it('ticks the box from the stored choice and stores each change', () => {
    const store = mapStore()
    store.items.set(DISC_KEY, 'hidden')
    const option = discOption(() => store)
    const box = fakeBox()
    wireDiscBox(box, option)
    expect(box.checked).toBe(true)
    box.checked = false
    box.listener?.()
    expect(store.items.get(DISC_KEY)).toBe('shown')
    box.checked = true
    box.listener?.()
    expect(option.read()).toBe('hidden')
  })

  it('does nothing on a page without the box', () => {
    expect(() => {
      wireDiscBox(null, discOption(mapStore))
    }).not.toThrow()
  })
})
