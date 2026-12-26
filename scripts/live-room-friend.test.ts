// The request that the other player's window of the battle room runs reads from Showdown's page.
import { afterEach, describe, expect, it, vi } from 'vitest'

import { requestIn } from './live-room-friend.ts'

const clientWith = (request: unknown) => ({ rooms: { 'battle-1': { request } } })

afterEach(() => vi.unstubAllGlobals())

describe('the open request in Showdown’s client (#258)', () => {
  // The new client keeps the room after a battle's end and sets its request to null.
  it('is none where the client holds null', () => {
    vi.stubGlobal('PS', clientWith(null))
    expect(requestIn('battle-1')).toBeUndefined()
  })

  it('is the number and the forced switch of the old client’s request', () => {
    vi.stubGlobal('app', clientWith({ rqid: 3, forceSwitch: [true], side: {} }))
    expect(requestIn('battle-1')).toEqual({ rqid: 3, forceSwitch: [true] })
  })
})
