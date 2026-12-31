import { describe, expect, it } from 'vitest'

import { SCENERY_KEY, sceneryOption } from './scenery-option'

/** A storage over a map; `refuses` makes reads and writes throw, as a browser may. */
function storage(held: Record<string, string> = {}, refuses = false) {
  const items = new Map(Object.entries(held))
  const refuse = () => {
    if (refuses) throw new Error('refused')
  }
  return {
    items,
    getItem: (key: string) => {
      refuse()
      return items.get(key) ?? null
    },
    setItem: (key: string, value: string) => {
      refuse()
      items.set(key, value)
    },
  }
}

describe('the chosen scenery', () => {
  it('is none until the player picks one', () => {
    expect(sceneryOption(() => storage()).read()).toBeUndefined()
  })

  it('is kept under its key for the next battle', () => {
    const store = storage()
    expect(sceneryOption(() => store).set('route_19_winter')).toBe(true)
    expect(store.items.get(SCENERY_KEY)).toBe('route_19_winter')
    expect(sceneryOption(() => store).read()).toBe('route_19_winter')
  })

  it('goes back to the battle’s own', () => {
    const store = storage({ [SCENERY_KEY]: 'route_19' })
    const option = sceneryOption(() => store)
    option.set(undefined)
    expect(option.read()).toBeUndefined()
    expect(sceneryOption(() => store).read()).toBeUndefined()
  })

  // Scene: a later version of the set drops a name that the browser still holds.
  it('counts a name that the set no longer holds as none', () => {
    const store = storage({ [SCENERY_KEY]: 'moon_base' })
    expect(sceneryOption(() => store).read()).toBeUndefined()
  })

  it('keeps the choice for the page where the browser refuses its storage', () => {
    const option = sceneryOption(() => storage({}, true))
    expect(option.read()).toBeUndefined()
    expect(option.set('route_19')).toBe(false)
    expect(option.read()).toBe('route_19')
    option.set(undefined)
    expect(option.read()).toBeUndefined()
  })

  it('does the same where reading the storage itself throws', () => {
    const option = sceneryOption(() => {
      throw new Error('refused')
    })
    expect(option.read()).toBeUndefined()
    expect(option.set('route_19')).toBe(false)
    expect(option.read()).toBe('route_19')
  })
})
