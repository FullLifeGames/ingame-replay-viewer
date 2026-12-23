// The follower against Showdown's requests where the game's turn comes apart (#231): a drag, a
// Baton Pass and Revival Blessing in Gen 9 battles. The list's order must agree with each request,
// and the instructions the game holds at a request must open the translation of what follows.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { startOrder } from '../gen3/live-pick'
import { Gen9Game, setOf } from '../gen3/live-sim-testing'
import { moveOf } from '../gen3/tables/lookup'
import { translate } from '../gen3/translate'
import { buildBattleScript } from '../script/build'
import { followOrder } from './party'

const base = (name: string) => Dex.species.get(name).baseSpecies

const requestOf = (game: Gen9Game): Protocol.Request => {
  const { request } = game.live.p1
  if (request === undefined) throw new Error('no request is open')
  return request
}

const instructionsOf = (log: string) =>
  translate(buildBattleScript(log, 'p1'), { live: true }).instructions.map(
    ({ instruction }) => instruction,
  )

/** A battle with the order at its start, and checks of that order and of what the game holds. */
function follow(game: Gen9Game) {
  const first = startOrder(buildBattleScript(game.live.p1.log, 'p1').teams.near, requestOf(game))
  const check = (label: string) => {
    const script = buildBattleScript(game.live.p1.log, 'p1')
    const ours = followOrder(first, script.events, 'near').map((at) =>
      base(script.teams.near[at]?.species ?? ''),
    )
    const theirs = requestOf(game).side?.pokemon.map(({ speciesForme }) => base(speciesForme)) ?? []
    expect(ours.slice(0, theirs.length), label).toEqual(theirs)
  }
  /** The instructions of the log as it stands now stay the start of every later translation. */
  const hold = () => {
    const held = instructionsOf(game.live.p1.log)
    const stays = () => {
      expect(instructionsOf(game.live.p1.log).slice(0, held.length)).toEqual(held)
    }
    return { held, stays }
  }
  return { check, hold }
}

const REVIVING = ['Splash', 'Revival Blessing', 'Baton Pass', 'U-turn']

describe.each([
  ['slower', 'Snorlax'],
  ['faster', 'Regieleki'],
])('the follower at Revival Blessing, the foe %s', (_, foe) => {
  const game = new Gen9Game({
    p1: [setOf('Magikarp', ['Splash'], 1), setOf('Pawmot', REVIVING), setOf('Blissey', ['Splash'])],
    p2: [setOf(foe, ['Tackle'])],
  })
  game.choose('team 123', 'team 1')
  const { check, hold } = follow(game)

  it('keeps the request’s order, and the turn’s lines before the list', () => {
    game.choose('move 1', 'move 1')
    check('after the faint')
    game.choose('switch 2')
    check('Pawmot in')
    game.choose('move 2', 'move 1')
    expect(requestOf(game).requestType).toBe('switch')
    check('asked')
    const asked = hold()
    expect(asked.held).toContainEqual(
      expect.objectContaining({ op: 'move', move: moveOf('Revival Blessing').number }),
    )
    game.choose('switch 2')
    check('revived')
    asked.stays()
    if (foe === 'Snorlax') {
      game.choose('switch 2', 'move 1')
      check('the revived one comes in')
    }
  })
})

describe('the follower at a drag and a Baton Pass', () => {
  const PAWMOT = ['Baton Pass', 'Splash', 'U-turn', 'Revival Blessing']
  const game = new Gen9Game({
    p1: [
      setOf('Pawmot', PAWMOT),
      setOf('Snorlax', ['Splash']),
      setOf('Blissey', ['Splash']),
      setOf('Mewtwo', ['Splash']),
    ],
    p2: [setOf('Skarmory', ['Roar', 'Splash', 'Dragon Tail'])],
  })
  game.choose('team 3142', 'team 1')
  const { check, hold } = follow(game)

  it('keeps the request’s order through each drag', () => {
    check('start')
    for (const move of ['move 1', 'move 3', 'move 1', 'move 3']) {
      game.choose('move 1', move)
      check(`after ${move}`)
      if (requestOf(game).requestType === 'switch') game.choose('switch 3')
    }
  })

  it('keeps it through a Baton Pass, and holds the turn’s lines at the pick', () => {
    const at =
      requestOf(game).side?.pokemon.findIndex(({ speciesForme }) => speciesForme === 'Pawmot') ?? 0
    if (at > 0) game.choose(`switch ${String(at + 1)}`, 'move 2')
    check('Pawmot in')
    game.choose('move 1', 'move 2')
    expect(requestOf(game).requestType).toBe('switch')
    check('Baton Pass asked')
    const asked = hold()
    expect(asked.held).toContainEqual(
      expect.objectContaining({ op: 'move', move: moveOf('Baton Pass').number }),
    )
    game.choose('switch 4')
    check('passed')
    asked.stays()
  })
})
