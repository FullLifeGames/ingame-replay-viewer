import { describe, expect, it } from 'vitest'

import { hasRoom } from './client'
import type { Box } from './room-place'
import { sightOf } from './room-watch'
import { OTHER, ROOM } from './testing'

const SCENE: Box = { left: 0, top: 56, width: 640, height: 360 }
const COLUMN: Box = { ...SCENE, height: 844 }

/** Showdown's page with the room `ROOM` in it; `boxes` counts the scene's, none while it hides. */
function page({ boxes = 1, scene = true } = {}) {
  const chat = {}
  const element = {
    getBoundingClientRect: () => COLUMN,
    contains: (other: unknown) => other === chat,
    querySelector: (selector: string) =>
      scene && selector === '.battle'
        ? { getClientRects: () => ({ length: boxes }), getBoundingClientRect: () => SCENE }
        : null,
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
    expect(sightOf(document, ROOM)).toEqual({ scene: SCENE, room: COLUMN, focused: false })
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
