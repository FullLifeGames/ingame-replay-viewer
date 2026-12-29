import { Dex } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { RANDOM_FORMATS } from '../../live/random-formats'
import { EMERALD_LIVE_PATH, LIVE_PAGE_PATH } from '../practice/live-names'
import { needsLine, roomGame } from './room-game'

const GEN5 = Dex.formats.all().filter(({ id }) => id.startsWith('gen5'))
const GEN9 = Dex.formats.all().filter(({ id }) => id.startsWith('gen9'))

/** What both pages ask of a format before they play it: Team Preview, and singles or doubles. A
 * Challenge Cup gets no button, though Gen 9's small ones have Team Preview: the server draws its
 * teams at random. */
const plays = (format: (typeof GEN9)[number]) =>
  Dex.formats.getRuleTable(format).has('teampreview') &&
  (format.gameType === 'singles' || format.gameType === 'doubles') &&
  format.team !== 'randomCC'

/** Black 2 plays the random formats of its list without Team Preview too (#269). */
const black2Plays = (format: (typeof GEN5)[number]) =>
  plays(format) || (RANDOM_FORMATS.black2 as readonly string[]).includes(format.id)

/** Emerald plays the random formats of its list without Team Preview too (#258). */
const emeraldPlays = (format: (typeof GEN9)[number]) =>
  plays(format) || (RANDOM_FORMATS.emerald as readonly string[]).includes(format.id)

describe('which game a battle room gets', () => {
  it('gives Black 2 to a Gen 5 battle, a hidden one too', () => {
    const black2 = {
      name: 'Black 2',
      screens: { count: 2, width: 256, height: 192 },
      controls: 170,
      page: LIVE_PAGE_PATH,
      needsSuspension: false,
    }
    expect(roomGame('battle-gen5ou-12')).toEqual(black2)
    expect(roomGame('battle-gen5doublesou-3-k2j4h5pw')).toEqual(black2)
  })

  it('offers it for every Gen 5 format of the simulator that the page plays, and no other', () => {
    expect(GEN5.filter(black2Plays).length).toBeGreaterThan(10)
    expect(GEN5.filter((format) => !black2Plays(format)).length).toBeGreaterThan(0)
    for (const format of GEN5) {
      expect(roomGame(`battle-${format.id}-1`) !== undefined, format.id).toBe(black2Plays(format))
    }
  })

  // Scene: a Gen 5 Random Battle sends the leads in at once (#269).
  it.each(RANDOM_FORMATS.black2)('gives the random format %s the Black 2 button', (format) => {
    expect(roomGame(`battle-${format}-12`)?.name).toBe('Black 2')
    expect(roomGame(`battle-${format}-12-k2j4h5pw`)?.name).toBe('Black 2')
  })

  it('gives Emerald to a Gen 9 battle, with its one screen and its page', () => {
    expect(roomGame('battle-gen9ou-12')).toEqual({
      name: 'Emerald',
      screens: { count: 1, width: 240, height: 160 },
      controls: 205,
      page: EMERALD_LIVE_PATH,
      needsSuspension: true,
    })
  })

  it('offers it for every Gen 9 format of the simulator that the page plays, and no other', () => {
    expect(GEN9.filter(emeraldPlays).length).toBeGreaterThan(30)
    expect(GEN9.filter((format) => !emeraldPlays(format)).length).toBeGreaterThan(1)
    const wrong = GEN9.filter(
      (format) => (roomGame(`battle-${format.id}-1`)?.name === 'Emerald') !== emeraldPlays(format),
    ).map(({ id }) => id)
    expect(wrong).toEqual([])
  })

  // Scene: of Gen 8, Emerald plays the Random Battle alone (#259).
  it('offers it for Gen 8 in the Random Battle of the list and no other format', () => {
    const gen8 = Dex.formats.all().filter(({ id }) => id.startsWith('gen8'))
    expect(gen8.length).toBeGreaterThan(30)
    const offered = gen8.filter(({ id }) => roomGame(`battle-${id}-1`) !== undefined)
    expect(offered.map(({ id }) => id)).toEqual(['gen8randombattle'])
    expect(roomGame('battle-gen8randombattle-12-k2j4h5pw')?.name).toBe('Emerald')
  })

  // Scene: Random Battles and Random Doubles send the leads in at once (#258).
  it.each(RANDOM_FORMATS.emerald)('gives the random format %s the Emerald button', (format) => {
    expect(roomGame(`battle-${format}-12`)?.name).toBe('Emerald')
    expect(roomGame(`battle-${format}-12-k2j4h5pw`)?.name).toBe('Emerald')
  })

  // The simulator lists no Champions format, so these are IDs of the pinned server's
  // config/formats.ts (SHOWDOWN_COMMIT in scripts/live-server.ts): each has Team Preview.
  it.each([
    'gen9championsvgc2026regmd',
    'gen9championsvgc2026regmdbo3',
    'gen9championsvgc2026regmc',
    'gen9championsvgc2026regmcbo3',
    'gen9championsou',
    'gen9championsdoublesou',
    'gen9championsbssregmd',
    'gen9championsnationaldex',
    'gen9championsuu',
    'gen9championscustomgame',
  ])('gives the Champions format %s the Emerald button', (format) => {
    expect(roomGame(`battle-${format}-12-k2j4h5pw`)?.name).toBe('Emerald')
  })

  it.each(['gen9championsrandombattle', 'gen9championsrandomdoublesbattle'])(
    'gives %s no button',
    (format) => {
      expect(roomGame(`battle-${format}-12`)).toBeUndefined()
    },
  )

  // Formats of the pinned server that the simulator's list lacks. They have no Team Preview.
  it.each([
    'gen9draftfactory',
    'gen9brokencup',
    'gen9superstaffbrosultimate',
    'gen9chatbats',
    'gen9babyrandombattle',
    'gen9freeforallrandombattle',
    'gen9monotyperandombattle',
    'gen9hackmonscup',
    'gen9challengecup1v1',
    'gen9freeforall',
    'gen9multibattle',
    'gen9triplesou',
  ])('gives %s no button', (format) => {
    expect(roomGame(`battle-${format}-12`)).toBeUndefined()
  })

  // Scene: a Battle Factory has Team Preview in Gen 9; VGC and 2v2 bring part of the team.
  it.each([
    'gen9battlefactory',
    'gen9doublesou',
    'gen9vgc2025regi',
    'gen9bssregi',
    'gen91v1',
    'gen92v2doubles',
    'gen912switch',
    'gen9partnersincrime',
    'gen9metronomebattle',
  ])('gives %s the Emerald button', (format) => {
    expect(roomGame(`battle-${format}-12-k2j4h5pw`)?.name).toBe('Emerald')
  })

  it('says which browsers Emerald needs', () => {
    expect(needsLine('Emerald')).toBe(
      'Emerald needs Firefox 153 or Chrome 137, or a later version.',
    )
  })

  it.each([
    ['a monotype random battle', 'battle-gen5monotyperandombattle-12'],
    ['a random double', 'battle-gen5randomdoublesbattle-12'],
    ['a Challenge Cup', 'battle-gen5challengecup1v1-12'],
    ['a Hackmons Cup', 'battle-gen5hackmonscup-12'],
    ['a Battle Factory', 'battle-gen5battlefactory-12'],
    ['a triple', 'battle-gen5triplesou-12'],
    ['a rotation battle', 'battle-gen5rotationou-12'],
    ['a free-for-all', 'battle-gen5freeforall-12'],
    ['a multi battle', 'battle-gen5multibattle-12'],
    ['a Gen 8 Battle Factory', 'battle-gen8battlefactory-12'],
    ['a Brilliant Diamond random battle', 'battle-gen8bdsprandombattle-12'],
    ['a Gen 8 battle', 'battle-gen8ou-12'],
    ['a chat room', 'lobby'],
    ['a room that only reads like a battle', 'view-battle-gen5ou-12'],
    ['a battle room without a number', 'battle-gen5ou'],
  ])('gives %s no button', (_, room) => {
    expect(roomGame(room)).toBeUndefined()
  })
})
