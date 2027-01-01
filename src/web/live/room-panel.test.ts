import { describe, expect, it } from 'vitest'

import { roomPanels } from './room-panel'

/** A button and its panel as far as the rule touches them. */
function pair(seen: string[], name: string) {
  let press: () => void = () => undefined
  const state = { open: false, expanded: 'false' }
  const button = {
    addEventListener: (_: 'click', listener: () => void) => {
      press = listener
    },
    setAttribute: (_: string, value: string) => {
      state.expanded = value
    },
    focus: () => {
      seen.push(`${name} button`)
    },
  }
  const box = {
    tabIndex: 0,
    classList: {
      toggle: (_: string, on: boolean) => {
        state.open = on
      },
    },
    focus: () => {
      seen.push(name)
    },
  }
  const click = () => {
    press()
  }
  return { button, box, state, press: click }
}

function bar() {
  const seen: string[] = []
  let key: (event: unknown) => void = () => undefined
  const panels = roomPanels(
    () => {
      seen.push('game')
    },
    {
      addEventListener: (_: 'keydown', listener: (event: never) => void) => {
        key = listener as (event: unknown) => void
      },
    },
  )
  const [list, kept] = [pair(seen, 'list'), pair(seen, 'kept')]
  const closeList = panels.add(list.button, list.box)
  panels.add(kept.button, kept.box)
  const escape = () => {
    let prevented = false
    key({
      key: 'Escape',
      preventDefault: () => {
        prevented = true
      },
      stopPropagation: () => undefined,
    })
    return prevented
  }
  return { seen, panels, list, kept, closeList, escape }
}

describe('the panels under the bar in the battle room', () => {
  it('opens at its button and takes the keys, and the same button closes it', () => {
    const { seen, list } = bar()
    list.press()
    expect(list.state).toEqual({ open: true, expanded: 'true' })
    expect(list.box.tabIndex).toBe(-1)
    list.press()
    expect(list.state).toEqual({ open: false, expanded: 'false' })
    expect(seen).toEqual(['list', 'list button', 'game'])
  })

  it('closes at Escape and gives the keys back to the game', () => {
    const { seen, kept, escape } = bar()
    kept.press()
    expect(escape()).toBe(true)
    expect(kept.state.open).toBe(false)
    // The game's place takes no focus while the top screen shows alone, so the button holds it first.
    expect(seen).toEqual(['kept', 'kept button', 'game'])
  })

  it('leaves Escape to the game with no panel open', () => {
    expect(bar().escape()).toBe(false)
  })

  it('holds one panel open at a time', () => {
    const { list, kept, panels, seen } = bar()
    list.press()
    kept.press()
    expect([list.state.open, kept.state.open]).toEqual([false, true])
    panels.keys()
    expect(seen.at(-1)).toBe('kept')
  })

  it('closes a panel on its owner’s word, and leaves another alone', () => {
    const { list, kept, closeList, panels, seen } = bar()
    kept.press()
    closeList()
    expect(kept.state.open).toBe(true)
    kept.press()
    list.press()
    closeList()
    expect(list.state.open).toBe(false)
    panels.keys()
    expect(seen.at(-1)).toBe('game')
  })
})
