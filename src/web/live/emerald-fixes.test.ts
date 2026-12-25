// The page hands the game a foe's species and shininess with the part that brings the Pokémon in
// (#251, #252).
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { speciesOf } from '../../gen3/tables/lookup'
import { atFirstMenu, teams } from './emerald-testing'

describe('a foe’s forme and shininess that Team Preview hid (#251, #252)', () => {
  it('reach the game with the part that brings it in', () => {
    const urshifu = { ...setOf('Urshifu-Rapid-Strike', ['Splash']), shiny: true }
    const p2 = [setOf('Snorlax', ['Splash']), urshifu]
    const page = atFirstMenu(new Gen9Game({ ...teams(), p2 }, 'gen9customgame'))
    expect(page.game.corrected).toEqual([])
    page.picks('move', 1)
    page.play('move 2', 'switch 2')
    const species = speciesOf('Urshifu-Rapid-Strike').number
    expect(page.game.corrected).toEqual([{ slot: 1, species, shiny: true }])
  })
})
