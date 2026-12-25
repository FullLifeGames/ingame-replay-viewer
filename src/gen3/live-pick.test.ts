import type { Protocol } from '@pkmn/protocol'
import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { followOrder } from '../live/party'
import { buildBattleScript } from '../script/build'
import { gameOf, held, requestIn } from './live-gimmick-testing'
import { livePick, startOrder, targetOf } from './live-pick'
import { Gen9Game, setOf } from './live-sim-testing'
import { LiveStopError } from './live-stop'
import { POSITION } from './stream/format'

const NAMES = ['Blissey', 'Scizor', 'Snorlax', 'Gengar', 'Garchomp', 'Lucario']
const MOVES = ['Splash', 'U-turn', 'Psystrike']
const base = (name: string) => Dex.species.get(name).baseSpecies

/** The player's team in Team Preview's order, Gengar at level 1 so that one hit faints it. */
const mine = () => NAMES.map((name) => setOf(name, MOVES, name === 'Gengar' ? 1 : 100))

const requestOf = (game: Gen9Game): Protocol.Request => {
  const { request } = game.live.p1
  if (request === undefined) throw new Error('no request is open')
  return request
}

/** The request's slot of a Pokémon, by its species. */
const slotOf = (game: Gen9Game, name: string): number =>
  requestOf(game).side?.pokemon.findIndex(({ speciesForme }) => speciesForme === name) ?? -1

// Scene: Team Preview puts Scizor in front of Blissey. Two switches by choice (Snorlax, then
// Garchomp), a switch back to Scizor, a U-turn that brings Gengar in at level 1, and a hit that
// faints it, so that the player picks its replacement from the list. Showdown's request moves the
// incoming Pokémon to the front each time; the follower must agree with each request.
describe('the party follower against the requests of a Gen 9 battle', () => {
  const game = new Gen9Game({ p1: mine(), p2: [setOf('Mewtwo', MOVES)] })
  game.choose('team 213456', 'team 1')
  const first = startOrder(buildBattleScript(game.live.p1.log, 'p1').teams.near, requestOf(game))

  /** Each team index as a pick of the list, then of the request, checked against the species. */
  function checkRequest(label: string): void {
    const script = buildBattleScript(game.live.p1.log, 'p1')
    const order = followOrder(first, script.events, 'near')
    const request = requestOf(game)
    const party = { species: script.teams.near.map(({ species }) => base(species)), order }
    request.side?.pokemon.forEach(({ speciesForme }, row) => {
      expect(base(speciesForme), `${label}: row ${String(row)}`).toBe(
        party.species[order[row] ?? -1],
      )
    })
    for (const team of order.keys()) {
      const pick = livePick(request, { kind: 'switch', slot: team }, party)
      if (pick.kind !== 'switch') throw new Error('a switch picked another kind')
      const member = request.side?.pokemon[pick.slot]
      expect(base(member?.speciesForme ?? ''), `${label}: team ${String(team)}`).toBe(
        party.species[team],
      )
    }
  }

  it('starts with the request, whose members are the team indexes in preview order', () => {
    expect(first).toEqual([1, 0, 2, 3, 4, 5])
    checkRequest('start')
  })

  it('follows two switches by choice, a switch back and a U-turn', () => {
    game.choose(`switch ${String(slotOf(game, 'Snorlax') + 1)}`, 'move 1')
    checkRequest('Snorlax in')
    game.choose(`switch ${String(slotOf(game, 'Garchomp') + 1)}`, 'move 1')
    checkRequest('Garchomp in')
    game.choose(`switch ${String(slotOf(game, 'Scizor') + 1)}`, 'move 1')
    checkRequest('Scizor back')
    game.choose('move 2', 'move 1')
    expect(requestOf(game).requestType).toBe('switch')
    checkRequest('after the U-turn')
    game.choose(`switch ${String(slotOf(game, 'Gengar') + 1)}`)
    checkRequest('Gengar in')
  })

  it('follows a forced switch after a faint', () => {
    game.choose('move 1', 'move psystrike')
    const request = requestOf(game)
    expect(request.requestType).toBe('switch')
    expect(request.side?.pokemon[0]?.fainted).toBe(true)
    checkRequest('after the faint')
    game.choose(`switch ${String(slotOf(game, 'Lucario') + 1)}`)
    checkRequest('Lucario in')
  })

  it('maps a move place to itself', () => {
    const request = requestOf(game)
    const party = { species: [], order: [] }
    for (const slot of [0, 1, 2]) {
      expect(livePick(request, { kind: 'move', place: slot }, party)).toEqual({
        kind: 'move',
        slot,
      })
    }
  })

  it('stops with a sentence that names both Pokémon when the order differs', () => {
    const request = requestOf(game)
    const script = buildBattleScript(game.live.p1.log, 'p1')
    const order = followOrder(first, script.events, 'near')
    const wrong = [order[1] ?? 0, order[0] ?? 0, ...order.slice(2)]
    const party = { species: script.teams.near.map(({ species }) => base(species)), order: wrong }
    const asked = order[0] ?? 0
    const failure = (() => {
      try {
        return livePick(request, { kind: 'switch', slot: asked }, party)
      } catch (error) {
        return error
      }
    })()
    expect(failure).toBeInstanceOf(LiveStopError)
    const name = party.species[asked]
    const there = request.side?.pokemon[wrong.indexOf(asked)]?.speciesForme
    expect((failure as LiveStopError).message).toBe(
      `The game picked ${name ?? ''}, but Showdown holds ${there ?? ''} at that place.`,
    )
  })

  it('stops by name on a slot the order lacks, and on a team that lacks a member', () => {
    const request = requestOf(game)
    const party = { species: NAMES.map(base), order: [0] }
    expect(() => livePick(request, { kind: 'switch', slot: 5 }, party)).toThrow(
      'The game picked Lucario, but Showdown holds nobody at that place.',
    )
    expect(() => startOrder([{ species: 'Blissey' }], request)).toThrow('the team holds no')
  })
})

// Scene: Garchomp and Cinderace lead a double. The game's pick names a target for every move, also
// for one that takes none.
describe('the target of a move (#251)', () => {
  const left = ['Earthquake', 'Doodle', 'Helping Hand', 'Struggle']
  const right = ['Acupressure', 'Dragon Darts', 'Splash', 'Tackle']
  const team = [setOf('Garchomp', left), setOf('Cinderace', right)]
  const game = new Gen9Game({ p1: team, p2: team }, 'gen9doublescustomgame')
  game.choose('team 12', 'team 12')
  const request = requestOf(game) as Protocol.MoveRequest
  const { near, far, nearRight, farRight } = POSITION
  const all = [near, far, nearRight, farRight]
  const at = (place: number, moves: readonly string[], move: string) =>
    all.map((picked) => targetOf(request, place, moves.indexOf(move), picked))

  it('drops the game’s target where Showdown takes none', () => {
    expect(at(0, left, 'Earthquake')).toEqual([{}, {}, {}, {}])
    const struggle = {
      ...request,
      active: [{ moves: [{ name: 'Struggle', id: 'struggle', target: 'randomNormal' }] }, null],
    } as unknown as Protocol.MoveRequest
    expect(targetOf(struggle, 0, 0, far)).toEqual({})
  })

  it('keeps a picked position that Showdown allows, as Showdown counts it', () => {
    expect(at(1, right, 'Dragon Darts')).toEqual([
      { target: -1 },
      { target: 1 },
      { reason: 'target' },
      { target: 2 },
    ])
    expect(at(1, right, 'Acupressure')).toEqual([
      { target: -1 },
      { reason: 'target' },
      { target: -2 },
      { reason: 'target' },
    ])
  })

  it('takes the ally where Showdown allows the ally alone', () => {
    expect(at(0, left, 'Helping Hand')).toEqual(all.map(() => ({ target: -2 })))
  })

  it('has no answer for a target that Showdown does not take, such as Doodle on the ally', () => {
    expect(at(0, left, 'Doodle')).toEqual([
      { reason: 'target' },
      { target: 1 },
      { reason: 'target' },
      { target: 2 },
    ])
  })

  it('names no target in a single', () => {
    const single = { ...request, active: [request.active[0]] } as Protocol.MoveRequest
    expect(targetOf(single, 0, left.indexOf('Doodle'), far)).toEqual({})
  })
})

describe('the target of a Z-Move (#252)', () => {
  // Scene: Earthquake hits everyone beside the user, and as a Z-Move it takes one foe or the ally.
  const garchomp = held('Garchomp', 'Groundium Z', ['Earthquake'])
  const team = [garchomp, garchomp]
  const request = requestIn(gameOf(team, 'gen9nationaldexdoubles', team))

  it('is the one that the game names, and none without the Z-Move', () => {
    const { far } = POSITION
    expect(targetOf(request, 0, { slot: 0, gimmick: 'zmove' }, far)).toEqual({ target: 1 })
    expect(targetOf(request, 0, 0, far)).toEqual({})
  })
})

// Curse of a Pokémon that is no Ghost aims at the user, so the game asks for no target and returns
// the user. Showdown lists Z-Curse with Curse's own target and demands one.
describe('the target of a status Z-Move that the game never asks for (#252)', () => {
  const curser = held('Blissey', 'Ghostium Z', ['Curse', 'Splash'])
  const ghost = held('Gengar', 'Ghostium Z', ['Curse'])
  const partner = held('Snorlax', '', ['Seismic Toss', 'Splash'])
  const frail = { ...held('Magikarp', '', ['Splash']), level: 1 }
  const gameFor = (near: typeof curser) =>
    gameOf([near, partner], 'gen9nationaldexdoubles', [frail, partner])
  const z = { slot: 0, gimmick: 'zmove' } as const

  it('is a foe for Curse of a Pokémon that is no Ghost', () => {
    const request = requestIn(gameFor(curser))
    expect(targetOf(request, 0, z, POSITION.near)).toEqual({ target: 1 })
    expect(targetOf(request, 0, 0, POSITION.near)).toEqual({})
  })

  it('is the one that the game names for a Ghost’s Curse', () => {
    const request = requestIn(gameFor(ghost))
    expect(targetOf(request, 0, z, POSITION.farRight)).toEqual({ target: 2 })
    expect(targetOf(request, 0, z, POSITION.near)).toEqual({ reason: 'target' })
  })

  // Scene: the left foe fainted with nobody to follow, and each target gives the same turn.
  it('changes nothing of the turn, with a foe fainted too', () => {
    const turnAt = (target: number) => {
      const game = gameFor(curser)
      game.choose('move 2, move 1 1', 'move 1, move 2')
      const before = game.live.p1.log.length
      expect(game.live.p1.log).toContain('|faint|p2a: Magikarp')
      game.choose(`move 1 ${String(target)} zmove, move 2`, 'pass, move 2')
      return game.live.p1.log.slice(before).replaceAll(/\|t:\|\d+/g, '')
    }
    const turn = turnAt(1)
    expect(turn).toContain('|-boost|p1a: Blissey|atk|1')
    expect(turn).toContain('|move|p1a: Blissey|Z-Curse|p1a: Blissey|')
    expect(turn).not.toContain('|-damage|p1a')
    expect(turn).not.toContain('|-start|p2')
    for (const target of [2, -2]) expect(turnAt(target)).toBe(turn)
  })
})
