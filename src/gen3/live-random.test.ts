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

const DYNAMAXED = (side: 'p1' | 'p2', who = '[^|]*', detail = '') =>
  new RegExp(`^\\|-start\\|${side}a: ${who}\\|Dynamax\\|${detail}`, 'm')

/** Gen 8's battles (#259): both sides Dynamax, and each line beside shows the scene. */
const GEN8: readonly (readonly [scene: string, RandomPair, seed: number, lines: RegExp[]])[] = [
  [
    'a single in which both sides Gigantamax, with a Roost, Rest or Recover move played',
    'plain8',
    17,
    [
      DYNAMAXED('p1', undefined, 'Gmax'),
      DYNAMAXED('p2', undefined, 'Gmax'),
      /^\|move\|p1a: [^|]*\|(Roost|Recover|Soft-Boiled|Rest)\|/m,
    ],
  ],
  [
    'a single in which a Chansey of more than 1,000 HP Dynamaxes',
    'plain8',
    4,
    [DYNAMAXED('p1', 'Chansey'), DYNAMAXED('p2'), /^\|-heal\|p1a: Chansey\|\d+\/\d{4}/m],
  ],
  [
    'a single in which Silvally’s Multi-Attack takes another type',
    'types8',
    26,
    [DYNAMAXED('p1', 'Silvally'), DYNAMAXED('p2'), /^\|move\|p1a: Silvally\|Max Geyser\|/m],
  ],
  [
    'a single in which Zoroark stands under its disguise',
    'ownZoroark8',
    7,
    [DYNAMAXED('p1'), DYNAMAXED('p2'), /^\|replace\|p1a: Zoroark\|/m],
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

describe('a Gen 8 random battle to its end (#259)', () => {
  it.each(GEN8)('plays %s', (_, pair, seed, lines) => {
    const { format, teams } = randomBattle(pair)
    const run = playRandom(format, teams, seed)

    for (const line of lines) expect(run.game.live.p1.log).toMatch(line)
    expect(run.differences).toEqual([])
    expect(run.requests).toBeGreaterThan(10)
    expect(run.compared).toBe(run.requests * 6)
    expect(run.stream?.ended).toBe(true)
    expect(run.disguised > 0).toBe(pair === 'ownZoroark8')
    expect(run.rejoins).toBeGreaterThan(0)
    // A Gigantamax takes its form and leaves it by FORM_CHANGE.
    const forms = run.stream?.held.filter(({ op }) => op === 'formChange').length ?? 0
    expect(forms > 0).toBe(/^\|-start\|[^\n]*\|Dynamax\|Gmax/m.test(run.game.live.p1.log))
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
