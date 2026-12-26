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
    expect(openRequest(ROOM)).toEqual({ rqid: 7, json: '{"rqid":7,"side":{}}' })
  })

  it('is none while the client waits, and before the room has one', () => {
    for (const request of [{ rqid: 7, wait: true }, undefined]) {
      holds(request)
      expect(openRequest(ROOM)).toBeUndefined()
    }
  })

  // The new client sets the room's request to null once the battle is over.
  it('is none once the battle is over', () => {
    holds(null)
    expect(openRequest(ROOM)).toBeUndefined()
  })
})
