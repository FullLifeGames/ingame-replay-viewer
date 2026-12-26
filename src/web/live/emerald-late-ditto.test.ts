// Emerald comes to a battle past turn 1 (#262) with a Ditto in front, which the log alone gives its
// own move back. The battle runs in @pkmn/sim, and the game is a stand-in.
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { emeraldPage, ROOM } from './emerald-testing'
import { firstKept } from './first-kept'

/** A store that holds nothing, as of a tab that came late. */
const noStore = () =>
  firstKept(() => ({ getItem: () => null, setItem: () => undefined, removeItem: () => undefined }))

describe('a late start with a leading Ditto and no request kept', () => {
  it('starts the game at the newest turn', () => {
    const ditto = { ...setOf('Ditto', ['Transform']), ability: 'Imposter' }
    const p1 = [ditto, setOf('Snorlax', ['Splash'])]
    const battle = new Gen9Game({ p1, p2: [setOf('Snorlax', ['Splash'])] }, 'gen9ou')
    battle.choose('team 12', 'team 1')
    for (const turn of ['move 1', 'switch 2']) battle.choose(turn, 'move 1')
    const page = emeraldPage(battle, undefined, { kept: noStore() })
    page.live.rejoin(ROOM, battle.live.p1)
    page.live.picked(page.game.channel)
    expect(page.game.asked).toEqual(['start'])
  })
})
