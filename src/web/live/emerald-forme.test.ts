// The page hands the game a foe's species with the part that brings the Pokémon in (#251).
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { speciesOf } from '../../gen3/tables/lookup'
import { atFirstMenu, teams } from './emerald-testing'

describe('a foe’s forme that Team Preview hid (#251)', () => {
  it('reaches the game with the part that brings it in', () => {
    const p2 = [setOf('Snorlax', ['Splash']), setOf('Urshifu-Rapid-Strike', ['Splash'])]
    const page = atFirstMenu(new Gen9Game({ ...teams(), p2 }, 'gen9customgame'))
    expect(page.game.corrected).toEqual([])
    page.picks('move', 1)
    page.play('move 2', 'switch 2')
    const species = speciesOf('Urshifu-Rapid-Strike').number
    expect(page.game.corrected).toEqual([{ slot: 1, species }])
  })
})
