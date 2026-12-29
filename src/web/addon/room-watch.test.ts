import { describe, expect, it } from 'vitest'

import { hasRoom } from './client'
import type { Box } from './room-place'
import { sightOf, typingIn } from './room-watch'
import { OTHER, ROOM } from './testing'

const SCENE: Box = { left: 0, top: 56, width: 640, height: 360 }
const COLUMN: Box = { ...SCENE, height: 844 }

/** Where the open request's words begin: 7 px under the scene in both clients' normal layout, and
 * 69 px above its foot in the dark strip of the old client's low window. */
const UNDER_IT = 423
const IN_STRIP = 347

/** What the page shows of the room. */
interface Shows {
  /** Counts the scene's boxes, none while it hides. */
  readonly boxes?: number
  readonly scene?: boolean
  readonly overlay?: boolean
  /** The top of an open request's words; none while no request shows. */
  readonly question?: number
  readonly flush?: boolean
}

/** Showdown's page with the room `ROOM` in it. */
function page({ boxes = 1, scene = true, overlay = false, question, flush = false }: Shows = {}) {
  const chat = {}
  const element = {
    getBoundingClientRect: () => COLUMN,
    contains: (other: unknown) => other === chat,
    querySelector: (selector: string) => {
      if (overlay && selector === '.overlay-controls') return {}
      if (flush && selector === '.battle-log .battle-controls') return {}
      if (question !== undefined && selector === '.battle-controls .whatdo') {
        return { getBoundingClientRect: () => ({ ...SCENE, top: question, height: 20 }) }
      }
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
    const buttons = (shows: Shows) => sightOf(page(shows).document, ROOM)?.buttons
    expect(buttons({ question: UNDER_IT })).toBe('under')
    expect(buttons({ overlay: true })).toBe('inside')
    expect(buttons({ overlay: true, question: IN_STRIP })).toBe('inside')
    expect(buttons({})).toBeUndefined()
  })

  // Scene: the old client in a window of 570 px of height or less draws a dark strip with its
  // buttons over the scene's foot, under no name of its own (#270).
  it('finds the buttons in the scene by their place, too', () => {
    const places = (shows: Shows) => {
      const sight = sightOf(page(shows).document, ROOM)
      return [sight?.buttons, sight?.overlaid]
    }
    expect(places({ question: IN_STRIP })).toEqual(['inside', true])
    expect(places({ question: 415 })).toEqual(['inside', true])
    expect(places({ question: 416 })).toEqual(['under', false])
    expect(places({ question: UNDER_IT })).toEqual(['under', false])
  })

  // Scene: the new client's chat holds the controls and scrolls them under its own edge.
  it('goes by no place in the chat', () => {
    const sight = sightOf(page({ question: IN_STRIP, flush: true }).document, ROOM)
    expect([sight?.buttons, sight?.overlaid]).toEqual(['under', false])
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
