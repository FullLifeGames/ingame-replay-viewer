import { describe, expect, it } from 'vitest'

import { ROOM_CSS } from './room-css'
import { watchStill } from './room-still'

type Listener = (event: unknown) => void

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
  watchStill(document as unknown as Document)
  const send = (type: string, at = 0) => heard.get(type)?.({ screenX: at, screenY: 7 })
  return { send, options, still: () => classes.has('irv-still') }
}

// Scene: the player clicked the lead, the mouse rests, and Showdown puts a button under it.
describe('the info box that opens under a resting mouse (#248)', () => {
  it('counts as still: a mouseover where the mouse was last', () => {
    const { send, still } = watched()
    send('pointerdown', 100)
    send('mouseover', 100)
    expect(still()).toBe(true)
  })

  it('does not where the mouse came there by a move, whichever event tells it first', () => {
    const { send, still } = watched()
    send('mousemove', 100)
    send('mouseover', 130)
    send('mousemove', 130)
    expect(still()).toBe(false)
  })

  it.each([
    ['a move to another place', 'mousemove', 101],
    ['a press', 'pointerdown', 100],
    ['a key, as the Tab that focuses a button', 'keydown', 100],
  ])('ends at %s', (_, type, at) => {
    const { send, still } = watched()
    send('mousemove', 100)
    send('mouseover', 100)
    send(type, at)
    expect(still()).toBe(false)
  })

  // Chromium may send a move with the mouse where it was, as the page changes under it.
  it('stays at a move to the same place', () => {
    const { send, still } = watched()
    send('mousemove', 100)
    send('mouseover', 100)
    send('mousemove', 100)
    expect(still()).toBe(true)
  })

  it('listens without holding up the page, before Showdown’s own handlers', () => {
    const { options, send } = watched({ box: false })
    expect(options).toEqual(Array.from({ length: 4 }, () => ({ capture: true, passive: true })))
    expect(() => send('mouseover', 1)).not.toThrow()
  })

  it('hides the box over our frame while it is in sight, and nowhere else', () => {
    expect(ROOM_CSS).toContain(
      '#irv-room.irv-still.irv-shown ~ #tooltipwrapper { visibility: hidden; }',
    )
  })
})
