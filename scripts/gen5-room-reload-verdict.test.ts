import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { coverTurn, picksOfChoice, silentUnder, verdictOf } from './gen5-room-reload-verdict'
import { shownIn, standing } from './live-room-log'

const loud = { count: 2048, heard: 900, peak: 0.4 }
const still = { count: 2048, heard: 0, peak: 0 }

const double = {
  requestType: 'move',
  active: [{ moves: [{ name: 'Surf' }] }, { moves: [{ name: 'Protect' }] }],
  side: {
    id: 'p1',
    pokemon: [
      { name: 'Wave', speciesForme: 'Gyarados' },
      { name: 'Wall', speciesForme: 'Ferrothorn' },
      { name: 'Bolt', speciesForme: 'Jolteon' },
    ],
  },
} as unknown as Protocol.Request

describe('what the run with a reload reads of its looks (#260)', () => {
  it('takes the turn from the words of the cover, and nothing from other words', () => {
    expect(coverTurn('Going to turn 4')).toBe(4)
    expect(coverTurn('Going to turn 12')).toBe(12)
    expect(coverTurn('Starting Black 2')).toBeUndefined()
    expect(coverTurn('')).toBeUndefined()
  })

  it('names each Pokémon’s pick of a double’s choice with its nickname', () => {
    expect(picksOfChoice(double, 'move 1 1, move 1')).toEqual([
      { made: { kind: 'move', name: 'Surf' }, by: { side: 'p1', name: 'Wave' } },
      { made: { kind: 'move', name: 'Protect' }, by: { side: 'p1', name: 'Wall' } },
    ])
  })

  it('leaves a place that passes out, and names a send-in by its species', () => {
    expect(picksOfChoice(double, 'switch 3, pass')).toEqual([
      { made: { kind: 'switch', name: 'Jolteon' }, by: { side: 'p1a' } },
    ])
  })

  it('takes a single’s choice as one pick of the whole side', () => {
    expect(picksOfChoice(double, 'move 1')).toEqual([
      { made: { kind: 'move', name: 'Surf' }, by: { side: 'p1' } },
    ])
  })

  it.each([
    [['as made', 'unseen'], true],
    [['as made', 'other'], false],
    [['unseen', 'unseen'], undefined],
    [[], undefined],
  ] as const)('judges %j as %s', (verdicts, ok) => {
    expect(verdictOf(verdicts)).toBe(ok)
  })

  it('passes the cover’s silence when every look with an output heard nothing', () => {
    expect(silentUnder([[], [still, still]])).toEqual({
      ok: true,
      saw: '1 look under the cover, all silent',
    })
  })

  it('misses it on one loud look', () => {
    expect(silentUnder([[still], [still, loud]]).ok).toBe(false)
  })

  it('misses it where no look had an output to listen at', () => {
    expect(silentUnder([[], []])).toEqual({
      ok: false,
      saw: 'no look under the cover had an output to listen at',
    })
  })
})

const member = (species: string, condition = '100/100', baseAbility = 'levitate') => ({
  name: species,
  speciesForme: species,
  condition,
  baseAbility,
})

/** Two places whose Pokémon fainted; Zoroark, fourth, and Scizor, last, come in. */
const fallen = {
  requestType: 'switch',
  forceSwitch: [true, true],
  side: {
    id: 'p1',
    pokemon: [
      member('Ferrothorn', '0 fnt'),
      member('Metagross', '0 fnt'),
      member('Latios'),
      member('Zoroark', '100/100', 'illusion'),
      member('Heatran'),
      member('Scizor'),
    ],
  },
} as unknown as Protocol.Request

const sentIn = (first: string, second: string) => [
  '|turn|0',
  `|switch|p1a: ${first}|${first}, M|100/100`,
  `|switch|p1b: ${second}|${second}, M|100/100`,
]

const judged = (log: readonly string[]) =>
  picksOfChoice(fallen, 'switch 6, switch 4').map(({ made, by }) => {
    const shown = shownIn(log, 0, by)
    return shown && standing(made, shown)
  })

describe('a switch to a Pokémon with Illusion (#262)', () => {
  it('passes where the log shows it under the name its disguise takes', () => {
    expect(judged(sentIn('Scizor', 'Scizor'))).toEqual(['as made', 'as made'])
  })

  it('passes where the other switch came first and gave the disguise', () => {
    expect(judged(sentIn('Scizor', 'Heatran'))).toEqual(['as made', 'as made'])
  })

  it('fails where another Pokémon came in', () => {
    expect(judged(sentIn('Scizor', 'Latios'))).toEqual(['as made', 'other'])
  })

  it('reads each place’s own line', () => {
    expect(judged(sentIn('Heatran', 'Scizor'))).toEqual(['other', 'as made'])
  })

  it('reads both places’ moves by their place, since a disguise takes a name', () => {
    const out = {
      requestType: 'move',
      active: [{ moves: [{ name: 'U-turn' }] }, { moves: [{ name: 'Night Slash' }] }],
      side: {
        id: 'p1',
        pokemon: [member('Scizor'), member('Zoroark', '100/100', 'illusion'), member('Heatran')],
      },
    } as unknown as Protocol.Request
    expect(picksOfChoice(out, 'move 1 1, move 1 1').map(({ by }) => by)).toEqual([
      { side: 'p1a' },
      { side: 'p1b' },
    ])
  })
})
