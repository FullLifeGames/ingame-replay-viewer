// The saved settings that pick the core (#266): where the browser refuses its storage or cannot store
// them again, the page hides the storage, and what EmulatorJS saved stays for the next visit.
import { describe, expect, it } from 'vitest'

import { hideStore, SAVED_SETTINGS, settleCore } from './one-core'

/** A storage that holds `text` under EmulatorJS's key; `full` refuses every write. */
function storage(text: string, full = false) {
  const kept = new Map([[SAVED_SETTINGS, text]])
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (full) throw new Error('QuotaExceededError')
      kept.set(key, value)
    },
    removeItem: (key: string) => void kept.delete(key),
  }
}

const SAVED = JSON.stringify({ settings: { volume: '0.4' }, controlSettings: { 0: 'keys' } })

describe('settleCore', () => {
  it('writes the core into the saved settings and keeps the rest', () => {
    const store = storage(SAVED)
    settleCore(() => store, 'plain')
    expect(JSON.parse(store.getItem(SAVED_SETTINGS) ?? '')).toMatchObject({
      settings: { volume: '0.4', retroarch_core: 'melonds' },
      controlSettings: { 0: 'keys' },
    })
  })

  // Scene: the player's browser storage is full, and an earlier visit saved another core.
  it('keeps the saved settings where the browser cannot store them again, and says so', () => {
    const store = storage(SAVED, true)
    expect(settleCore(() => store, 'plain')).toBe(false)
    expect(store.getItem(SAVED_SETTINGS)).toBe(SAVED)
  })

  it('leaves what EmulatorJS saved without settings', () => {
    const store = storage('{"cheats":[]}')
    expect(settleCore(() => store, 'plain')).toBe(true)
    expect(store.getItem(SAVED_SETTINGS)).toBe('{"cheats":[]}')
  })

  // Scene: the player blocks the storage of other sites, and the page stands in Showdown's room.
  it('says that the browser refuses its storage', () => {
    const refused = () => {
      throw new Error('SecurityError')
    }
    expect(settleCore(refused, 'plain')).toBe(false)
    expect(settleCore(() => ({ ...storage(SAVED), getItem: refused }), 'plain')).toBe(false)
    expect(settleCore(() => storage(SAVED), 'plain')).toBe(true)
  })

  it.each(['{"settings":', 'null'])('drops settings that cannot be read: %s', (text) => {
    const store = storage(text)
    settleCore(() => store, 'plain')
    expect(store.getItem(SAVED_SETTINGS)).toBeNull()
  })
})

it('hides a refused storage, so a look at it finds none', () => {
  const window = {
    get localStorage(): unknown {
      throw new Error('SecurityError')
    },
  }
  hideStore(window)
  expect(window.localStorage).toBeUndefined()
})
