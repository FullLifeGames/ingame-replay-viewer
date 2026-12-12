import { describe, expect, it } from 'vitest'

import { KEY } from '../wasm/keys'
import { keyDown, type KeyEventLike, keyUp } from './key-events'
import { keyHolder } from './keys'

function event(code: string, extra: Partial<KeyEventLike> = {}) {
  const seen = { prevented: false }
  const like: KeyEventLike = {
    code,
    repeat: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    target: { tagName: 'BODY' },
    preventDefault: () => {
      seen.prevented = true
    },
    ...extra,
  }
  return { like, seen }
}

describe('the key events of the Emerald page (#193)', () => {
  it('takes a mapped key, stops the browser from using it and gives the new bits', () => {
    const holder = keyHolder()
    const { like, seen } = event('KeyX')
    expect(keyDown(holder, like, 3)).toBe(KEY.A)
    expect(seen.prevented).toBe(true)
  })

  it('leaves Space to the browser', () => {
    const { like, seen } = event('Space')
    expect(keyDown(keyHolder(), like, 0)).toBeUndefined()
    expect(seen.prevented).toBe(false)
  })

  it('ignores the repeat of a key held down', () => {
    const holder = keyHolder()
    keyDown(holder, event('KeyX').like, 0)
    const { like, seen } = event('KeyX', { repeat: true })
    expect(keyDown(holder, like, 50)).toBeUndefined()
    // The browser's own repeat is still ours to swallow, so a button does not click again.
    expect(seen.prevented).toBe(true)
  })

  it.each(['INPUT', 'TEXTAREA', 'SELECT'])('ignores a key typed in a %s', (tagName) => {
    const { like, seen } = event('KeyZ', { target: { tagName } })
    expect(keyDown(keyHolder(), like, 0)).toBeUndefined()
    expect(seen.prevented).toBe(false)
  })

  it('ignores a key with Ctrl, Alt or Meta, which the browser uses', () => {
    for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      expect(keyDown(keyHolder(), event('KeyZ', extra).like, 0)).toBeUndefined()
    }
  })

  it('gives the bits again when a key goes up, wherever the focus is', () => {
    const holder = keyHolder()
    keyDown(holder, event('KeyX').like, 0)
    keyDown(holder, event('ArrowUp').like, 0)
    // Arrow up stays low for its minimum hold, so its bit is still set one frame later.
    const up = event('ArrowUp', { target: { tagName: 'INPUT' } }).like
    expect(keyUp(holder, up, 1)).toBe(KEY.A | KEY.UP)
    expect(keyUp(holder, event('KeyX').like, 100)).toBe(0)
  })

  it('says nothing for the up of a key it never took', () => {
    expect(keyUp(keyHolder(), event('KeyX').like, 0)).toBeUndefined()
  })
})
