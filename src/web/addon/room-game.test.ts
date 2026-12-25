import { Dex } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { roomGame } from './room-game'

const GEN5 = Dex.formats.all().filter(({ id }) => id.startsWith('gen5'))

/** What the Gen 5 page asks of a format before it plays it: Team Preview, and singles or doubles. */
const plays = (format: (typeof GEN5)[number]) =>
  Dex.formats.getRuleTable(format).has('teampreview') &&
  (format.gameType === 'singles' || format.gameType === 'doubles')

describe('which game a battle room gets', () => {
  it('gives Black 2 to a Gen 5 battle, a hidden one too', () => {
    const black2 = { name: 'Black 2', screens: { count: 2, width: 256, height: 192 } }
    expect(roomGame('battle-gen5ou-12')).toEqual(black2)
    expect(roomGame('battle-gen5doublesou-3-k2j4h5pw')).toEqual(black2)
  })

  it('offers it for every Gen 5 format of the simulator that the page plays, and no other', () => {
    expect(GEN5.filter(plays).length).toBeGreaterThan(10)
    expect(GEN5.filter((format) => !plays(format)).length).toBeGreaterThan(1)
    for (const format of GEN5) {
      expect(roomGame(`battle-${format.id}-1`) !== undefined, format.id).toBe(plays(format))
    }
  })

  it.each([
    ['a random battle', 'battle-gen5randombattle-12'],
    ['a random double', 'battle-gen5randomdoublesbattle-12'],
    ['a Challenge Cup', 'battle-gen5challengecup1v1-12'],
    ['a Hackmons Cup', 'battle-gen5hackmonscup-12'],
    ['a Battle Factory', 'battle-gen5battlefactory-12'],
    ['a triple', 'battle-gen5triplesou-12'],
    ['a rotation battle', 'battle-gen5rotationou-12'],
    ['a free-for-all', 'battle-gen5freeforall-12'],
    ['a multi battle', 'battle-gen5multibattle-12'],
    ['a Gen 9 battle', 'battle-gen9ou-12'],
    ['a chat room', 'lobby'],
    ['a room that only reads like a battle', 'view-battle-gen5ou-12'],
    ['a battle room without a number', 'battle-gen5ou'],
  ])('gives %s no button', (_, room) => {
    expect(roomGame(room)).toBeUndefined()
  })
})
