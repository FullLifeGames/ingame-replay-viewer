import { describe, expect, it } from 'vitest'

import { ROOM_CSS } from './room-css'
import { watchInfoBox } from './room-info-box'

type Listener = (event: unknown) => void

/** One of Showdown's elements that open an info box, and one that does not, such as our frame. */
const BUTTON = { closest: (selector: string) => (selector === '.has-tooltip' ? {} : null) }
const OTHER = { closest: () => null }

/** Showdown's page as the watcher sees it: its events, and our box on its body. */
function watched({ box = true } = {}) {
  const classes = new Set<string>()
  const heard = new Map<string, Listener>()
  const options: unknown[] = []
  const element = {
    classList: {
      toggle: (name: string, on: boolean) => {
        if (on) classes.add(name)
        else classes.delete(name)
      },
    },
  }
  const document = {
    getElementById: (id: string) => (box && id === 'irv-room' ? element : null),
    addEventListener: (type: string, listener: Listener, how: unknown) => {
      heard.set(type, listener)
      options.push(how)
    },
  }
  watchInfoBox(document as unknown as Document)
  const send = (type: string, at = 0, target: unknown = BUTTON) =>
    heard.get(type)?.({ screenX: at, screenY: 7, target })
  return {
    send,
    key: (key: string) => heard.get('keydown')?.({ key }),
    options,
    shows: () => classes.has('irv-hover'),
  }
}

describe('Showdown’s info box over the game (#248)', () => {
  it('shows while the player hovers one of Showdown’s buttons', () => {
    const { send, shows } = watched()
    send('mouseover', 130)
    send('mousemove', 130)
    expect(shows()).toBe(true)
  })

  // Scene: the player clicked the lead, the mouse rests, and Showdown puts a button under it.
  it('stays hidden where the box opens under a resting mouse, until the mouse moves', () => {
    const { send, shows } = watched()
    send('mousedown', 100)
    send('mouseover', 100)
    expect(shows()).toBe(false)
    send('mousemove', 100)
    expect(shows()).toBe(false)
    send('mousemove', 101)
    expect(shows()).toBe(true)
  })

  // Scene: Showdown took the button away under the mouse, so no `mouseout` closed its box, and the
  // player moves the mouse onto the game.
  it('hides a box that lost its button, once the mouse is elsewhere', () => {
    const { send, shows } = watched()
    send('mousemove', 100)
    send('mouseover', 300, OTHER)
    expect(shows()).toBe(false)
  })

  it('shows at a press on a button, and not at one beside it', () => {
    const { send, shows } = watched()
    send('mousedown', 100)
    expect(shows()).toBe(true)
    send('mousedown', 100, OTHER)
    expect(shows()).toBe(false)
  })

  it('shows for a player who tabs through Showdown’s buttons, and at no other key', () => {
    const { key, shows } = watched()
    key('a')
    expect(shows()).toBe(false)
    key('Tab')
    expect(shows()).toBe(true)
  })

  it('takes an event on the document itself, which has no element', () => {
    const { send, shows } = watched()
    send('mousemove', 100, {})
    expect(shows()).toBe(false)
  })

  it('listens without holding up the page, before Showdown’s own handlers', () => {
    const { options, send } = watched({ box: false })
    expect(options).toEqual(Array.from({ length: 4 }, () => ({ capture: true, passive: true })))
    expect(() => send('mouseover', 1)).not.toThrow()
  })

  it('is hidden over our frame in sight alone, and never once the player locked it', () => {
    expect(ROOM_CSS).toContain(
      '#irv-room.irv-shown:not(.irv-hover) ~ #tooltipwrapper:not(.tooltip-locked) {\n  visibility: hidden;\n}',
    )
  })
})
