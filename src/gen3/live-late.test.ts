// A game that comes to a battle late (#260), after a reload of the Showdown tab, against one that
// played along: whole battles of @pkmn/sim, with a late start at every request past turn 1, those
// that say to wait too (#265). The first
// request is the kept one, or the one that the log gives back; the log hides it in some battles.
import { describe, expect, it } from 'vitest'

import { randomBattle, type RandomPair } from '../../scripts/live-random-teams'
import { GEN9_TEAM_A, GEN9_TEAM_B } from '../../scripts/live-teams-gen9'
import { type LateRun, lateRun } from './live-late-testing'
import { playRandom, type RandomRun } from './live-random-testing'

/** Each battle's requests past turn 1, and at how many of them the log hides the first request. */
const BATTLES: readonly (readonly [
  pair: RandomPair,
  seed: number,
  counts: { readonly requests: number; readonly hidden: number },
])[] = [
  ['terapagos', 1, { requests: 41, hidden: 34 }],
  ['ownZoroark', 13, { requests: 38, hidden: 38 }],
  ['morpeko', 3, { requests: 36, hidden: 0 }],
  ['ownZoroarkDouble', 20, { requests: 20, hidden: 14 }],
  ['terapagosDouble', 1, { requests: 26, hidden: 24 }],
  ['revival', 45, { requests: 17, hidden: 0 }],
  ['plain8', 17, { requests: 33, hidden: 0 }],
  ['plain8', 4, { requests: 44, hidden: 0 }],
  ['types8', 26, { requests: 23, hidden: 0 }],
  ['ownZoroark8', 7, { requests: 48, hidden: 36 }],
  // No Team Preview: foes come by their MON before the late start and after it.
  ['plain', 3, { requests: 46, hidden: 0 }],
]

const messagesOf = ({ game }: RandomRun) => game.messages.p1

function played(pair: RandomPair, seed: number): readonly string[] {
  const { format, teams } = randomBattle(pair)
  return messagesOf(playRandom(format, teams, seed))
}

const inPlace = ({ starts }: LateRun) => starts.flatMap(({ held }) => Object.values(held.places))
const taken = ({ starts }: LateRun) =>
  starts.map(({ held }) => held.near.some((mon) => mon?.gimmick === 'dynamax'))

describe('a game that comes to a battle late', { timeout: 120_000 }, () => {
  it.each(BATTLES)('holds what one holds that played along, in %s %i', (pair, seed, counts) => {
    const messages = played(pair, seed)
    const [kept, bare] = [lateRun(messages, true), lateRun(messages, false)]
    expect([...kept.unknown, ...kept.differences, ...bare.differences]).toEqual([])
    expect({ requests: kept.requests, hidden: bare.unknown.length }).toEqual(counts)
    // A member on the bench gets the HP of the request once.
    for (const { written } of kept.starts) expect(new Set(written).size).toBe(written.length)
  })

  it('holds it in a battle with Team Preview', () => {
    const teams = { p1: [...GEN9_TEAM_A], p2: [...GEN9_TEAM_B] }
    const messages = messagesOf(playRandom('gen9ou', teams, 1))
    const [kept, bare] = [lateRun(messages, true), lateRun(messages, false)]
    expect([...kept.unknown, ...kept.differences, ...bare.differences]).toEqual([])
    expect(kept.requests).toBeGreaterThan(20)
  })

  it('comes to turns with the player’s Zoroark in its disguise', () => {
    const run = lateRun(played('ownZoroark', 13), true)
    expect(inPlace(run).some((place) => 'disguise' in place)).toBe(true)
  })

  it('comes to the turns of a Dynamax, and to those after it', () => {
    const under = taken(lateRun(played('plain8', 17), true))
    const first = under.indexOf(true)
    expect(first).toBeGreaterThan(-1)
    expect(under.indexOf(false, first)).toBeGreaterThan(first)
  })
})
