import { describe, expect, it } from 'vitest'

import { hasRoom } from './client'
import type { Box } from './room-place'
import { sightOf, typingIn } from './room-watch'
import { OTHER, ROOM } from './testing'

const SCENE: Box = { left: 0, top: 56, width: 640, height: 360 }
const COLUMN: Box = { ...SCENE, height: 844 }

/** Showdown's page with the room `ROOM` in it; `boxes` counts the scene's, none while it hides. */
function page({ boxes = 1, scene = true, overlay = false, question = false, flush = false } = {}) {
  const chat = {}
  const element = {
    getBoundingClientRect: () => COLUMN,
    contains: (other: unknown) => other === chat,
    querySelector: (selector: string) => {
      if (overlay && selector === '.overlay-controls') return {}
      if (flush && selector === '.battle-log .battle-controls') return {}
      if (question && selector === '.battle-controls .whatdo') return {}
      return scene && selector === '.battle'
        ? { getClientRects: () => ({ length: boxes }), getBoundingClientRect: () => SCENE }
        : null
    },
  }
  const document = {
    activeElement: {},
    getElementById: (id: string) => (id === `room-${ROOM}` ? element : null),
  }
  return { chat, document: document as unknown as Document }
}

describe('the battle room in sight', () => {
  it('has the boxes of its scene and its element', () => {
    const { document } = page()
    expect(sightOf(document, ROOM)).toEqual({
      scene: SCENE,
      room: COLUMN,
      focused: false,
      overlaid: false,
      flush: false,
    })
  })

  // The new client draws them into the scene in a low room, or by the player's layout.
  it('tells whether Showdown’s controls lie in the scene', () => {
    expect(sightOf(page({ overlay: true }).document, ROOM)?.overlaid).toBe(true)
  })

  // Scene: the new client takes its controls out of the scene at the battle's end, at an empty
  // request and at a reconnect. The buttons did not move under the scene by that (#257).
  it('tells where Showdown’s buttons stand by what shows of an open request alone', () => {
    const buttons = (shows: Parameters<typeof page>[0]) =>
      sightOf(page(shows).document, ROOM)?.buttons
    expect(buttons({ question: true })).toBe('under')
    expect(buttons({ overlay: true })).toBe('inside')
    expect(buttons({ overlay: true, question: true })).toBe('inside')
    expect(buttons({})).toBeUndefined()
  })

  it('tells whether the controls stand in the chat, right under the scene', () => {
    expect(sightOf(page({ flush: true }).document, ROOM)?.flush).toBe(true)
    expect(sightOf(page().document, ROOM)?.flush).toBe(false)
  })

  it('tells whether the focus lies in it', () => {
    const { document, chat } = page()
    Object.assign(document, { activeElement: chat })
    expect(sightOf(document, ROOM)?.focused).toBe(true)
  })

  it('is none while the client hides it, rebuilds it or shows another', () => {
    expect(sightOf(page({ boxes: 0 }).document, ROOM)).toBeUndefined()
    expect(sightOf(page({ scene: false }).document, ROOM)).toBeUndefined()
    expect(sightOf(page().document, OTHER)).toBeUndefined()
  })
})

describe('whether the player is typing', () => {
  const at = (activeElement: object | null) => typingIn({ activeElement } as unknown as Document)

  it('is so with text in a text field, a textarea or a contenteditable', () => {
    expect(at({ tagName: 'INPUT', type: 'text', value: 'gg' })).toBe(true)
    expect(at({ tagName: 'TEXTAREA', value: 'gg' })).toBe(true)
    expect(at({ tagName: 'PRE', isContentEditable: true, textContent: 'gg\n' })).toBe(true)
  })

  // Both clients put the focus into the empty chat box by themselves.
  it('is not so in an empty one', () => {
    expect(at({ tagName: 'TEXTAREA', value: '' })).toBe(false)
    expect(at({ tagName: 'PRE', isContentEditable: true, textContent: '\n' })).toBe(false)
  })

  it('is not so at a button, a box to tick, the body or nothing', () => {
    expect(at({ tagName: 'BUTTON', textContent: 'Pikachu' })).toBe(false)
    expect(at({ tagName: 'INPUT', type: 'checkbox', value: 'on' })).toBe(false)
    expect(at({ tagName: 'BODY', textContent: 'Showdown' })).toBe(false)
    expect(at(null)).toBe(false)
  })
})

describe('whether the client still has a room', () => {
  it('goes by its list of rooms', () => {
    const client = { rooms: { [ROOM]: {} } }
    expect(hasRoom(client, ROOM)).toBe(true)
    expect(hasRoom(client, OTHER)).toBe(false)
  })

  it('counts as yes without such a list', () => {
    expect(hasRoom(undefined, ROOM)).toBe(true)
    expect(hasRoom({}, ROOM)).toBe(true)
  })
})
