// A press at turn 1 by a page that never saw Team Preview, with a leading Ditto that copied its foe
// (#262), in a battle of @pkmn/sim. Every number of the game is invented.
import { describe, expect, it } from 'vitest'

import { setOf } from '../../gen5/backend/live-testing'
import { REPLAY_NUMBERS as NUMBERS } from '../../gen5/backend/replay.fixtures'
import { CopyBattle } from './live-copies-testing'

describe('a press at turn 1 with a leading Ditto and no preview', () => {
  // Scene: the request lists the foe's moves as Ditto's.
  it('gives the party Transform and the menu the copied moves', () => {
    const ditto = setOf('Ditto', ['Transform'], { ability: 'Imposter' })
    const foe = setOf('Starmie', ['Psychic', 'Surf', 'Splash', 'Recover'], { ability: 'Pressure' })
    const teams = { p1: [ditto, setOf('Blissey', ['Splash'], { ability: 'Pressure' })], p2: [foe] }
    const battle = new CopyBattle(teams, NUMBERS, { late: true })
    expect(battle.follow.start?.teams.parties.near[0]?.moves).toEqual(['Transform'])
    expect(battle.shown()).toEqual(battle.held())
  })
})
