import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { firstKept, type FirstStore } from './first-kept'

const ROOM = 'battle-gen5ou-1'
const OTHER = 'battle-gen5ou-2'
const request = (requestType: string, rqid: number) =>
  ({ requestType, rqid, side: { id: 'p1', pokemon: [] } }) as unknown as Protocol.Request
const PREVIEW = request('team', 1)
const FIRST = request('move', 3)

/** A tab's store, which a reload of the tab leaves. */
function tab(): FirstStore & { readonly kept: Map<string, string> } {
  const kept = new Map<string, string>()
  return {
    kept,
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  }
}

describe('the first request that the frame keeps', () => {
  it('comes back after a reload of the tab, with Team Preview’s', () => {
    const store = tab()
    const before = firstKept(() => store)
    before.keep(ROOM, PREVIEW)
    before.keep(ROOM, FIRST)
    expect(firstKept(() => store).read(ROOM)).toEqual({ preview: PREVIEW, first: FIRST })
  })

  it('stays the first one', () => {
    const kept = firstKept(tab)
    const store = tab()
    const one = firstKept(() => store)
    one.keep(ROOM, FIRST)
    one.keep(ROOM, request('move', 5))
    expect(one.read(ROOM)).toEqual({ first: FIRST })
    expect(kept.read(ROOM)).toEqual({})
  })

  // Scene: the player makes the battle private, and Showdown gives it a new ID.
  it('stays with a battle that became private', () => {
    const store = tab()
    const kept = firstKept(() => store)
    kept.keep(ROOM, FIRST)
    expect(kept.read(`${ROOM}-abcdefgh1234567pw`)).toEqual({ first: FIRST })
  })

  it('goes when another battle takes its place', () => {
    const store = tab()
    const kept = firstKept(() => store)
    kept.keep(ROOM, FIRST)
    expect(kept.read(OTHER)).toEqual({})
    kept.keep(OTHER, PREVIEW)
    expect(kept.read(ROOM)).toEqual({})
    expect(kept.read(OTHER)).toEqual({ preview: PREVIEW })
    expect(store.kept.size).toBe(1)
  })

  it('goes at the battle’s end', () => {
    const store = tab()
    const kept = firstKept(() => store)
    kept.keep(ROOM, FIRST)
    kept.drop()
    expect(store.kept.size).toBe(0)
  })

  it.each(['{', 'null', '[]', '{"room":7}', `{"room":"${ROOM}","first":3,"preview":{}}`])(
    'reads nothing from %s',
    (text) => {
      const store = tab()
      const kept = firstKept(() => store)
      kept.keep(ROOM, FIRST)
      for (const key of store.kept.keys()) store.kept.set(key, text)
      expect(kept.read(ROOM)).toEqual({})
    },
  )

  it.each(['the store itself', 'getItem', 'setItem', 'removeItem'])(
    'goes on without it where the browser refuses %s',
    (refused) => {
      const store = tab()
      const deny = () => {
        throw new Error('SecurityError')
      }
      const kept = firstKept(
        refused === 'the store itself' ? deny : () => ({ ...store, [refused]: deny }),
      )
      expect(() => {
        kept.keep(ROOM, FIRST)
        kept.read(ROOM)
        kept.drop()
      }).not.toThrow()
    },
  )
})
