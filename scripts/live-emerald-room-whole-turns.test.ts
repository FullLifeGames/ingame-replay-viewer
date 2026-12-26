// What the friend of a whole battle reads of Showdown's client (#258). The function runs in
// Showdown's page, so the spec stubs that page's globals.
import { afterEach, describe, expect, it, vi } from 'vitest'

import { openRequest } from './live-emerald-room-whole-turns.ts'

const ROOM = 'battle-gen9randombattle-1'

const holds = (request: unknown) => {
  vi.stubGlobal('PS', { rooms: { [ROOM]: { request } } })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the client’s open request', () => {
  it('is its JSON with its ID', () => {
    holds({ rqid: 7, side: {} })
    expect(openRequest(ROOM)).toEqual({ rqid: 7, wait: false, json: '{"rqid":7,"side":{}}' })
  })

  // The far side's party stands in its wait too, while the near side alone decides (#261).
  it('holds the side of a wait, marked as one', () => {
    holds({ rqid: 7, wait: true, side: { pokemon: [] } })
    expect(openRequest(ROOM)).toEqual({
      rqid: 7,
      wait: true,
      json: '{"rqid":7,"wait":true,"side":{"pokemon":[]}}',
    })
  })

  it('is none before the room has one', () => {
    holds(undefined)
    expect(openRequest(ROOM)).toBeUndefined()
  })

  // The new client sets the room's request to null once the battle is over.
  it('is none once the battle is over', () => {
    holds(null)
    expect(openRequest(ROOM)).toBeUndefined()
  })
})
