// The saved settings that pick the core (#266): a browser that cannot store them again keeps what
// EmulatorJS saved.
import { describe, expect, it } from 'vitest'

import { SAVED_SETTINGS, settleCore } from './one-core'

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
    settleCore(store, 'plain')
    expect(JSON.parse(store.getItem(SAVED_SETTINGS) ?? '')).toMatchObject({
      settings: { volume: '0.4', retroarch_core: 'melonds' },
      controlSettings: { 0: 'keys' },
    })
  })

  // Scene: the player's browser storage is full.
  it('leaves the saved settings where the browser cannot store them again', () => {
    const store = storage(SAVED, true)
    settleCore(store, 'plain')
    expect(store.getItem(SAVED_SETTINGS)).toBe(SAVED)
  })

  it.each(['{"settings":', 'null'])('drops settings that cannot be read: %s', (text) => {
    const store = storage(text)
    settleCore(store, 'plain')
    expect(store.getItem(SAVED_SETTINGS)).toBeNull()
  })
})
