// The random formats that live play holds (#258, D9), against the simulator's own rules.
import { Dex, toID } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { playsRandom, RANDOM_FORMATS } from './random-formats'

/** What a format must have so that the game can play it without Team Preview: six members, no two
 * alike, a disguise that carries the copied member's level, and one or two on a side. */
function lacks(id: string): string[] {
  const format = Dex.formats.get(id)
  const rules = Dex.formats.getRuleTable(format)
  const needs: Readonly<Record<string, boolean>> = {
    'the simulator’s rules': format.exists,
    'teams drawn by the server': format.team !== undefined,
    'no Team Preview': !rules.has('teampreview'),
    'six members': rules.maxTeamSize === 6,
    'Species Clause': rules.has('speciesclause'),
    'Illusion Level Mod': rules.has('illusionlevelmod'),
    'singles or doubles': format.gameType === 'singles' || format.gameType === 'doubles',
  }
  return Object.keys(needs).filter((need) => !needs[need])
}

describe('the random formats of live play (#258)', () => {
  it('are the Gen 9 random battles in singles and doubles, and Gen 8’s in singles', () => {
    expect([...RANDOM_FORMATS]).toEqual([
      'gen9randombattle',
      'gen9unratedrandombattle',
      'gen9randombattleblitz',
      'gen9randomdoublesbattle',
      'gen8randombattle',
    ])
  })

  it.each(RANDOM_FORMATS)('%s has what the game needs', (id) => {
    expect(lacks(id)).toEqual([])
    // The room's ID and the battle's `|tier|` line name the format by this ID.
    expect(toID(Dex.formats.get(id).name)).toBe(id)
  })

  // The last two have what `lacks` asks for: nobody has played them in the module.
  it.each([
    'gen9freeforallrandombattle',
    'gen9multirandombattle',
    'gen9monotyperandombattle',
    'gen9babyrandombattle',
    'gen9hackmonscup',
    'gen9challengecup1v1',
    'gen9championsrandombattle',
    'gen9championsrandomdoublesbattle',
    'gen9randombattlesharedpowerb12p6',
    'gen9randombattlemayhem',
    'gen99for9randombattle',
    'gen9chatbats',
    'gen9superstaffbrosultimate',
    // Gen 8's other formats with drawn teams. BDSP's has what `lacks` asks for, and no Dynamax.
    'gen8bdsprandombattle',
    'gen8battlefactory',
    'gen8bssfactory',
    'gen8hackmonscup',
    'gen8freeforallrandombattle',
    'gen8multirandombattle',
    'gen9ou',
    '',
  ])('leaves %j out', (id) => {
    expect(playsRandom(id)).toBe(false)
  })

  it('knows each of its own', () => {
    expect(RANDOM_FORMATS.every(playsRandom)).toBe(true)
  })
})
