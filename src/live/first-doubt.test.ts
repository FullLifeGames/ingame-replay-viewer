// Where the log of a running battle does not say what its first request was (#260), scene by scene
// in battles of @pkmn/sim: the rebuild gives up by name, and the request that the page kept goes
// before it.
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../gen3/live-sim-testing'
import type { LiveBattle } from './battle'
import { firstBattle, isLate } from './first-request'
import { FirstUnknownError } from './first-unknown'

const FOE = [setOf('Skarmory', ['Splash', 'Whirlwind'])]

/** A battle of `p1` after the turns `turns`, a foe that lets it be. */
function after(p1: PokemonSet[], turns: readonly string[], format = 'gen5customgame') {
  const game = new Gen9Game({ p1, p2: FOE }, format)
  game.choose('team 1', 'team 1')
  const first = game.live.p1
  for (const turn of turns) {
    game.choose(turn, game.live.p2.request?.requestType === 'move' ? 'move 1' : undefined)
  }
  return { first, now: game.live.p1 }
}

const named = ({ request }: ReturnType<typeof after>['now']) =>
  request?.side?.pokemon.map(({ name }) => name)

/** What the rebuild gives up on, or the names of the party it gives. */
function rebuilt(now: ReturnType<typeof after>['now']) {
  try {
    return named(firstBattle(now))
  } catch (error) {
    if (!(error instanceof FirstUnknownError)) throw error
    return { why: error.why, who: error.who }
  }
}

const MEW = setOf('Mew', ['Splash', 'U-turn'])
const SNORLAX = setOf('Snorlax', ['Splash', 'Self-Destruct'])
const ZOROARK = { ...setOf('Zoroark', ['Splash', 'Memento', 'U-turn']), ability: 'Illusion' }

describe('an own Zoroark', () => {
  it('stands in no way while it was never out', () => {
    const { now } = after([MEW, ZOROARK, SNORLAX], ['switch 3', 'switch 3'])
    expect(rebuilt(now)).toEqual(['Mew', 'Zoroark', 'Snorlax'])
  })

  it('hides who came in once it was out under another’s name', () => {
    const { now } = after([MEW, ZOROARK, SNORLAX], ['switch 2', 'switch 2'])
    expect(now.log).not.toContain('|p1a: Zoroark')
    expect(rebuilt(now)).toEqual({ why: 'disguise', who: 'Zoroark' })
  })

  it('does so once it fainted, whose HP the request lists no more', () => {
    const { now } = after([MEW, ZOROARK, SNORLAX], ['switch 2', 'move 2', 'switch 2'])
    expect(rebuilt(now)).toEqual({ why: 'disguise', who: 'Zoroark' })
  })

  it('stands in no way of the request that the page kept', () => {
    const { first, now } = after([MEW, ZOROARK, SNORLAX], ['switch 2', 'switch 2'])
    expect(firstBattle(now, first.request)).toEqual({ ...first, dropped: [] })
  })
})

describe('two alike', () => {
  const other = { ...SNORLAX, evs: { ...SNORLAX.evs, hp: 252 } }

  it('stand in no way while one alone was out, which its most HP tells', () => {
    const { first, now } = after([MEW, SNORLAX, other], ['switch 3', 'switch 3'])
    const back = firstBattle(now).request?.side?.pokemon
    expect(back?.map(({ maxhp }) => maxhp)).toEqual(
      first.request?.side?.pokemon.map(({ maxhp }) => maxhp),
    )
  })

  it('hide who came in once both were out', () => {
    const { now } = after([MEW, SNORLAX, other], ['switch 2', 'switch 3', 'switch 3'])
    expect(rebuilt(now)).toEqual({ why: 'alike', who: 'Snorlax' })
  })

  // Scene: the lead fainted, and the request lists no HP of it any more.
  it('hide it once one of them fainted', () => {
    const { now } = after([SNORLAX, MEW, SNORLAX], ['move 2', 'switch 2'])
    expect(now.request?.side?.pokemon.map(({ fainted }) => fainted)).toContain(true)
    expect(rebuilt(now)).toEqual({ why: 'alike', who: 'Snorlax' })
  })

  it('stand in no way where the one that is left has other HP than the one that fainted', () => {
    const { first, now } = after([SNORLAX, MEW, other], ['move 2', 'switch 2'])
    expect(firstBattle(now).request?.side).toEqual(first.request?.side)
  })

  it('hide it where both have as many HP', () => {
    const { now } = after([MEW, SNORLAX, SNORLAX], ['switch 2'])
    expect(rebuilt(now)).toEqual({ why: 'alike', who: 'Snorlax' })
  })
})

describe('a forme with other stats', () => {
  const palafin = { ...setOf('Palafin', ['Splash']), ability: 'Zero to Hero' }

  it('gives up on one that changed for good', () => {
    const { now } = after([palafin, MEW], ['switch 2'], 'gen9customgame')
    expect(rebuilt(now)).toEqual({ why: 'forme', who: 'Palafin' })
  })

  it('takes one whose stats stay, and a Pokémon that took its Tera', () => {
    const mimikyu = { ...setOf('Mimikyu', ['Splash']), ability: 'Disguise' }
    const game = new Gen9Game({ p1: [mimikyu, MEW], p2: [setOf('Mew', ['Dark Pulse'])] })
    game.choose('team 1', 'team 1')
    const first = game.live.p1
    game.choose('move 1 terastallize', 'move 1')
    expect(game.live.p1.log).toMatch(/\|detailschange\|p1a: Mimikyu\|Mimikyu-Busted/)
    const { request } = firstBattle(game.live.p1)
    expect(request?.side).toEqual(first.request?.side)
  })
})

describe('moves copied from the foe', () => {
  const copier = (name: string, ...moves: string[]) => setOf(name, moves)
  const MIMIC = copier('Mew', 'Mimic', 'Tackle')
  const SMEARGLE = copier('Smeargle', 'Sketch', 'Tackle')
  const DITTO = copier('Ditto', 'Transform')
  const IMPOSTER = { ...DITTO, ability: 'Imposter' }
  const COPIED = ['move 2', 'move 1']
  const moves = ({ request }: LiveBattle) => request?.side?.pokemon.map((mon) => mon.moves)

  // Ditto learns Transform alone, so what it held before the copy is sure (own-copy.ts).
  it.each([
    { how: 'Transform', lead: DITTO, turns: ['move 1'] },
    { how: 'Imposter', lead: IMPOSTER, turns: ['move 1'] },
    { how: 'Imposter at the start, after it left', lead: IMPOSTER, turns: ['switch 2', 'move 1'] },
  ])('give a Ditto its own move back: $how', ({ lead, turns }) => {
    const { now } = after([lead, SNORLAX], turns)
    expect(now.log).toContain('-transform|p1a: Ditto')
    expect(moves(firstBattle(now))).toEqual([['transform'], ['splash', 'selfdestruct']])
  })

  it.each([
    { how: 'Sketch', lead: SMEARGLE, turns: COPIED, line: '-activate|p1a: Smeargle|move: Sketch' },
    {
      how: 'Sketch, after it left',
      lead: SMEARGLE,
      turns: [...COPIED, 'switch 2'],
      line: 'Sketch',
    },
    { how: 'Mimic', lead: MIMIC, turns: COPIED, line: '-start|p1a: Mew|Mimic|Splash' },
  ])('give up on the start: $how', ({ lead, turns, line }) => {
    const { first, now } = after([lead, SNORLAX], turns)
    expect(now.log).toContain(line)
    expect(rebuilt(now)).toEqual({ why: 'copied', who: lead.species })
    expect(firstBattle(now, first.request)).toEqual({ ...first, dropped: [] })
  })

  it.each([
    { how: 'Mimic', lead: MIMIC, turns: [...COPIED, 'switch 2'] },
    { how: 'Transform', lead: DITTO, turns: ['move 1', 'switch 2'] },
    { how: 'Transform, and came back', lead: DITTO, turns: ['move 1', 'switch 2', 'switch 2'] },
  ])('stand in no way once the Pokémon left: $how', ({ lead, turns }) => {
    const { first, now } = after([lead, SNORLAX], turns)
    expect(moves(firstBattle(now))).toEqual(moves(first))
  })
})

describe('whether a battle is late', () => {
  const { first, now } = after([MEW, SNORLAX], ['switch 2'])

  it('is not at Team Preview or at the first request for a move', () => {
    const game = new Gen9Game({ p1: [MEW], p2: FOE }, 'gen5customgame')
    expect(isLate(game.live.p1)).toBe(false)
    expect(isLate(first)).toBe(false)
  })

  it('is from turn 2 on, and in turn 1 once the player has to send one in', () => {
    expect(isLate(now)).toBe(true)
    expect(isLate({ ...now, request: undefined })).toBe(true)
    const forced = after([MEW, SNORLAX], ['move 2']).now
    expect(forced.request?.requestType).toBe('switch')
    expect(isLate(forced)).toBe(true)
  })
})

describe('the request that the page kept', () => {
  it('counts for the same team alone', () => {
    const { now } = after([MEW, SNORLAX], ['switch 2'])
    const other = after([SNORLAX, ZOROARK], []).first.request
    expect(named(firstBattle(now, other))).toEqual(['Mew', 'Snorlax'])
  })

  it('counts for a request for a move alone', () => {
    const { first, now } = after([MEW, SNORLAX], ['switch 2'])
    const lead = { ...first.request, requestType: 'team' } as typeof first.request
    expect(named(firstBattle(now, lead))).toEqual(['Mew', 'Snorlax'])
  })

  it('leaves a battle with no open request to its caller', () => {
    const { now } = after([MEW, SNORLAX], ['switch 2'])
    expect(() => firstBattle({ ...now, request: undefined })).toThrow('asks the player for nothing')
  })
})
