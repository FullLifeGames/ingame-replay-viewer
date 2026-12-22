import { describe, expect, it } from 'vitest'

import { NEAR_KEY, nearChoice } from './near-choice'

function store(value: string | null = null) {
  const kept = new Map(value === null ? [] : [[NEAR_KEY, value]])
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, text: string) => {
      kept.set(key, text)
    },
  }
}

const refusing = () => {
  throw new Error('SecurityError')
}

// Scene: the visitor watched from player 2's side, reloads and picks the next replay (#220).
describe('nearChoice', () => {
  it('keeps the side and reads it back', () => {
    const storage = store()
    nearChoice(() => storage).set('p2')
    expect(storage.kept.get('irv-gen5-near')).toBe('p2')
    expect(nearChoice(() => storage).read()).toBe('p2')
  })

  it('reads player 1 with nothing stored or a foreign value', () => {
    expect(nearChoice(() => store()).read()).toBe('p1')
    expect(nearChoice(() => store('p9')).read()).toBe('p1')
  })

  it('keeps the side for this page when the storage throws', () => {
    const choice = nearChoice(refusing)
    expect(choice.read()).toBe('p1')
    choice.set('p2')
    expect(choice.read()).toBe('p2')
  })
})
