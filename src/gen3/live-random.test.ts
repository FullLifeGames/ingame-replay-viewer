// Whole random battles in Emerald's live play, with no ROM (#258): the simulator plays teams of
// Showdown's own generator to the end, and at every request the near side of the stream equals the
// request. The seeds are chosen for the scenes they hold.
import { describe, expect, it } from 'vitest'

import { randomBattle, type RandomPair } from '../../scripts/live-random-teams'
import { playRandom } from './live-random-testing'

const BATTLES: readonly (readonly [scene: string, RandomPair, seed: number, line: RegExp])[] = [
  [
    'a single in which Terapagos turns Stellar',
    'terapagos',
    1,
    /^\|detailschange\|p1a: Terapagos\|Terapagos-Stellar/m,
  ],
  [
    'a single in which Zoroark stands under its disguise for some turns',
    'ownZoroark',
    13,
    /^\|replace\|p1a: Zoroark\|/m,
  ],
  [
    'a single in which a Terastallized Hangry Morpeko comes back',
    'morpeko',
    3,
    /^\|switch\|p1a: Morpeko\|Morpeko-Hangry/m,
  ],
  [
    'a double in which Zoroark stands beside the member it copies',
    'ownZoroarkDouble',
    20,
    /^\|replace\|p1[ab]: Zoroark\|/m,
  ],
  [
    'a double in which Terapagos turns Stellar',
    'terapagosDouble',
    1,
    /^\|detailschange\|p1[ab]: Terapagos\|Terapagos-Stellar/m,
  ],
  [
    'a double in which Pawmot revives its partner in place',
    'revival',
    45,
    /^\|-heal\|p1: ([^|]*)\|.*Revival Blessing\n\|switch\|p1[ab]: \1\|/m,
  ],
]

/** How many members Zoroark shows as, one after the other. */
const COPIED: Partial<Record<RandomPair, number>> = { ownZoroark: 1, ownZoroarkDouble: 2 }

describe('a random battle to its end', () => {
  it.each(BATTLES)('plays %s', (_, pair, seed, line) => {
    const { format, teams } = randomBattle(pair)
    const { game, stream, requests, compared, disguised, differences } = playRandom(
      format,
      teams,
      seed,
    )

    expect(game.live.p1.log).toMatch(line)
    expect(differences).toEqual([])
    expect(requests).toBeGreaterThan(10)
    expect(compared).toBe(requests * 6)
    expect(stream?.ended).toBe(true)
    expect(disguised > 0).toBe(pair.startsWith('ownZoroark'))
    const copied = stream?.held.flatMap((one) => (one.op === 'disguise' ? [one.slot] : []))
    expect(new Set(copied).size).toBe(COPIED[pair] ?? 0)
  })
})

// Scene: a team of six with its own Zoroark brings four, so Zoroark shows as one of the four (#258).
describe('a battle that brings four of six', () => {
  it('plays a double with Zoroark’s disguise to its end', () => {
    const { teams } = randomBattle('ownZoroarkDouble')
    const run = playRandom('gen9vgc2025regi', teams, 21)

    expect(run.game.live.p1.log).toContain('|teamsize|p1|4')
    expect(run.game.live.p1.log).toMatch(/^\|replace\|p1[ab]: Zoroark\|/m)
    expect(run.differences).toEqual([])
    expect(run.requests).toBeGreaterThan(10)
    expect(run.compared).toBe(run.requests * 4)
    expect(run.disguised).toBeGreaterThan(0)
    expect(run.stream?.ended).toBe(true)
  })
})
