// The other player's window of the battle room runs: the request that it reads from Showdown's page,
// and the button it clicks for a turn.
import type { Page } from '@playwright/test'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import { friendIn, requestIn } from './live-room-friend.ts'

const send = vi.fn()
vi.mock('./gen5-live-practice-client.ts', () => ({
  clientFlow: () => ({ send: (_page: unknown, text: string) => void send(text) }),
}))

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

// A move of Blue's could knock Red's Pokémon out first, and then the log never shows Red's pick.
describe.each(['old', 'new'] as const)('Blue’s switch in the %s client (#270)', (client) => {
  const { moves, switches } = SHOWDOWN_BUTTONS[client]

  /** Blue, whose window shows `shown`: the buttons' words by their selector. */
  function blue(shown: Record<string, string[]>, double = false) {
    const clicks: string[] = []
    const button = (words = '') => ({
      waitFor: () => (words === '' ? Promise.reject(new Error('no button')) : Promise.resolve()),
      innerText: () => Promise.resolve(`${words}\nmore`),
      click: () => Promise.resolve(void clicks.push(words)),
    })
    const locator = (selector: string) => {
      const found = selector.split(', ').flatMap((each) => shown[each] ?? [])
      return {
        count: () => Promise.resolve(found.length),
        first: () => button(found[0]),
        nth: (at: number) => button(found[at]),
      }
    }
    const prng = { random: (below: number) => below - 1, double }
    return { clicks, friend: friendIn(client, { locator } as unknown as Page, 'battle-1', prng) }
  }

  it('clicks a Pokémon to send in and no move', async () => {
    const { friend, clicks } = blue({ [moves]: ['Surf'], [switches]: ['Zapdos', 'Skarmory'] })
    expect(await friend.switchOut()).toBe('Skarmory')
    expect(clicks).toEqual(['Skarmory'])
  })

  it('clicks a move where no Pokémon can go in', async () => {
    const { friend, clicks } = blue({ [moves]: ['Surf'] })
    expect(await friend.switchOut()).toBe('Surf')
    expect(clicks).toEqual(['Surf'])
  })

  it('leaves a double to Showdown’s default, as a move does', async () => {
    const { friend, clicks } = blue({ [moves]: ['Surf'], [switches]: ['Zapdos'] }, true)
    send.mockClear()
    expect(await friend.switchOut()).toBe('default')
    expect([clicks, send.mock.calls]).toEqual([[], [['/choose default']]])
  })
})
