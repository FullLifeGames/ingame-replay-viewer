// The page hands the game a foe that its table does not hold as Showdown shows it by a MON, in the
// part that brings the Pokémon in (#258).
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { speciesOf } from '../../gen3/tables/lookup'
import { atFirstMenu, teams } from './emerald-testing'

describe('a foe’s forme and shininess that Team Preview hid (#251, #252)', () => {
  it('reach the game with the part that brings it in', () => {
    const urshifu = { ...setOf('Urshifu-Rapid-Strike', ['Splash']), shiny: true }
    const p2 = [setOf('Snorlax', ['Splash']), urshifu]
    const page = atFirstMenu(new Gen9Game({ ...teams(), p2 }, 'gen9customgame'))
    const mons = () => page.game.parts.flat().filter(({ op }) => op === 'mon')
    expect(mons()).toEqual([])
    page.picks('move', 1)
    page.play('move 2', 'switch 2')
    const species = speciesOf('Urshifu-Rapid-Strike').number
    expect(mons()).toMatchObject([{ side: 'far', slot: 1, mon: { species, shiny: true } }])
    expect(page.game.parts.at(-1)?.[0]?.op).toBe('mon')
  })
})
