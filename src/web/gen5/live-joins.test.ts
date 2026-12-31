// The rule of who of the foe's Pokémon joins (#269), without a game: the start of a battle by its
// room, and the foes that are due.
import { describe, expect, it } from 'vitest'

import type { FoeJoin } from '../../gen5/foe-join'
import { refusalOf } from '../../gen5/backend/live-refusal'
import { randomGame, randomTeams, RandomView } from '../../gen5/backend/live-random-testing'
import { LIVE_TEAMS, startedBattle } from '../../gen5/backend/live-testing'
import { gen5Specie } from '../../gen5/backend/names'
import { REPLAY_NUMBERS as NUMBERS } from '../../gen5/backend/replay.fixtures'
import { LiveFollow } from './live-follow'
import { LiveJoins, startIn } from './live-joins'
import { errorLine } from './live-words'

describe('the start of a battle by its room', () => {
  const { script, request } = startedBattle(LIVE_TEAMS, { format: 'gen5ou' })

  it('takes the foe’s party from Team Preview where there is one', () => {
    const { teams } = startIn('battle-gen5ou-1', script, request, NUMBERS)
    expect(teams.parties.far.map(({ species }) => species)).not.toContain('Unown')
  })

  // Scene: `/challenge you, gen5randombattle @@@ Team Preview`; the room keeps the random
  // format's ID, and both teams are listed.
  it('takes it from Team Preview in a Random Battle that has one by a rule', () => {
    const foes = ['unfezant', 'pelipper', 'jellicent', 'rotom', 'ditto', 'golem'] as const
    const shown = ['Unfezant', 'Pelipper', 'Jellicent', 'Rotom-Wash', 'Ditto', 'Golem']
    const preview = startedBattle(randomTeams(foes), { format: 'gen5randombattle@@@Team Preview' })
    const room = 'battle-gen5randombattle-1'
    const { teams } = startIn(room, preview.script, preview.request, NUMBERS)
    expect(teams.parties.far.map(({ species }) => species)).toEqual(shown)
    const follow = new LiveFollow()
    follow.rejoin(room, preview.live)
    follow.follow(NUMBERS)
    expect(follow.replay?.parties.opponent.map(({ species }) => species)).toEqual(
      shown.map((name) => gen5Specie(name).num),
    )
  })

  // Scene: a custom game without Team Preview, where the foe may hold two alike.
  it('refuses another battle without Team Preview by its words', () => {
    const { live } = startedBattle(LIVE_TEAMS, { format: 'gen5customgame@@@!Team Preview' })
    const follow = new LiveFollow()
    const heard = () => {
      follow.rejoin('battle-gen5customgame-1', live)
      follow.follow(NUMBERS)
    }
    expect(refusalOf(heard)).toEqual({ kind: 'preview' })
    try {
      heard()
    } catch (error) {
      expect(errorLine(error)).toBe(
        'Black 2 plays only Gen 5 Random Battles and battles with Team Preview. Play it in your Showdown tab.',
      )
    }
    expect.assertions(2)
  })
})

describe('the foes that are due', () => {
  const written = new RandomView().follow(randomGame(['golem'])).replay?.parties.opponent[0]
  const join = (slot: number): FoeJoin => {
    if (written === undefined) throw new Error('the battle has no foe')
    return { slot, species: 'Golem', written }
  }

  it('are those of every build since the last run, each taken once', () => {
    const joins = new LiveJoins()
    joins.add([join(1)])
    joins.add([])
    joins.add([join(2), join(3)])
    expect(joins.take().map(({ slot }) => slot)).toEqual([1, 2, 3])
    expect(joins.take()).toEqual([])
  })

  it('are none once the entry holds them', () => {
    const joins = new LiveJoins()
    joins.add([join(1)])
    joins.entered()
    joins.add([join(2)])
    expect(joins.take().map(({ slot }) => slot)).toEqual([2])
  })
})
