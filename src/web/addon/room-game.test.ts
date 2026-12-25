import { Dex } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { EMERALD_LIVE_PATH, LIVE_PAGE_PATH } from '../practice/live-names'
import { needsLine, roomGame } from './room-game'

const GEN5 = Dex.formats.all().filter(({ id }) => id.startsWith('gen5'))
const GEN9 = Dex.formats.all().filter(({ id }) => id.startsWith('gen9'))

/** What Emerald's page asks of a format before it plays it: Team Preview, singles, and that the
 * player brings the whole team. */
const emeraldPlays = (format: (typeof GEN9)[number]) => {
  const rules = Dex.formats.getRuleTable(format)
  return rules.has('teampreview') && format.gameType === 'singles' && rules.pickedTeamSize === null
}

/** What the Gen 5 page asks of a format before it plays it: Team Preview, and singles or doubles. */
const plays = (format: (typeof GEN5)[number]) =>
  Dex.formats.getRuleTable(format).has('teampreview') &&
  (format.gameType === 'singles' || format.gameType === 'doubles')

describe('which game a battle room gets', () => {
  it('gives Black 2 to a Gen 5 battle, a hidden one too', () => {
    const black2 = {
      name: 'Black 2',
      screens: { count: 2, width: 256, height: 192 },
      page: LIVE_PAGE_PATH,
      needsSuspension: false,
    }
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

  it('gives Emerald to a Gen 9 battle, with its one screen and its page', () => {
    expect(roomGame('battle-gen9ou-12')).toEqual({
      name: 'Emerald',
      screens: { count: 1, width: 240, height: 160 },
      page: EMERALD_LIVE_PATH,
      needsSuspension: true,
    })
  })

  it('offers it for every Gen 9 format of the simulator that the page plays, and no other', () => {
    expect(GEN9.filter(emeraldPlays).length).toBeGreaterThan(20)
    expect(GEN9.filter((format) => !emeraldPlays(format)).length).toBeGreaterThan(10)
    const wrong = GEN9.filter(
      (format) => (roomGame(`battle-${format.id}-1`)?.name === 'Emerald') !== emeraldPlays(format),
    ).map(({ id }) => id)
    expect(wrong).toEqual([])
  })

  // The simulator lists no Champions format, so these are the IDs of the pinned server's
  // config/formats.ts (SHOWDOWN_COMMIT in scripts/live-server.ts): singles with Team Preview that
  // the rules above would offer, and one of each other kind.
  it.each([
    'gen9championsou',
    'gen9championsnationaldex',
    'gen9championsbssregmd',
    'gen9championsbssregmc',
    'gen9championsuu',
    'gen9championscustomgame',
    'gen9championsdraft',
    'gen9championsnatdexdraft',
    'gen9championsdoublesou',
    'gen9championsvgc2026regmd',
    'gen9championsrandombattle',
  ])('gives the Champions format %s no button', (format) => {
    expect(roomGame(`battle-${format}-12`)).toBeUndefined()
  })

  it('gives Battle Factory, which has Team Preview, its button', () => {
    expect(roomGame('battle-gen9battlefactory-12')?.name).toBe('Emerald')
  })

  it('says which browsers Emerald needs', () => {
    expect(needsLine('Emerald')).toBe(
      'Emerald needs Firefox 153 or Chrome 137, or a later version.',
    )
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
    ['a Gen 9 random battle', 'battle-gen9randombattle-12'],
    ['a Gen 9 double', 'battle-gen9doublesou-12'],
    // The pinned server's formats that the simulator does not list.
    ['a 1v2 Switch double', 'battle-gen912switch-12'],
    ['a Partners in Crime double', 'battle-gen9partnersincrime-12'],
    ['a Metronome Battle double', 'battle-gen9metronomebattle-12'],
    ['a Draft Factory battle', 'battle-gen9draftfactory-12'],
    ['a Broken Cup battle', 'battle-gen9brokencup-12'],
    ['a Super Staff Bros battle', 'battle-gen9superstaffbrosultimate-12'],
    ['a Chat Bats battle', 'battle-gen9chatbats-12'],
    ['a Gen 9 Battle Stadium single', 'battle-gen9bssregi-12'],
    ['a Gen 9 battle of one against one', 'battle-gen91v1-12'],
    ['a Gen 8 battle', 'battle-gen8ou-12'],
    ['a chat room', 'lobby'],
    ['a room that only reads like a battle', 'view-battle-gen5ou-12'],
    ['a battle room without a number', 'battle-gen5ou'],
  ])('gives %s no button', (_, room) => {
    expect(roomGame(room)).toBeUndefined()
  })
})
