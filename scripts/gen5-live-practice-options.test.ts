import { describe, expect, it } from 'vitest'

import { backgroundOf } from '../src/gen5/background'
import { practiceOptions, roomOf, sideOf } from './gen5-live-practice-options'
import { offeredTeams, PRACTICE_TEAMS } from './live-teams'

// Scene: the builder asks the practice run for a battle room by its number, so the run lands on a
// known background.
describe('roomOf', () => {
  it('takes a room by its number, with the background its format and ID give', () => {
    expect(roomOf('12', 'gen5ou')).toEqual({
      n: 12,
      id: 'battle-gen5ou-12',
      background: backgroundOf({ format: '[Gen 5] OU' }, 'battle-gen5ou-12'),
    })
    expect(roomOf('12', 'gen5doublesou').background).toBe(
      backgroundOf({ format: '[Gen 5] Doubles OU' }, 'battle-gen5doublesou-12'),
    )
  })

  it('follows the format it gets', () => {
    expect(roomOf('3', 'gen9ou').id).toBe('battle-gen9ou-3')
  })

  it('refuses a room that is no whole number from 1, by name', () => {
    for (const value of ['x', 'film', '0', '-2', '1.5', ''])
      expect(() => roomOf(value, 'gen5ou')).toThrow(/gen5-live-practice: --room takes a whole/)
  })
})

// Scene: the builder starts the run from the command line; the options keep their defaults, and
// `--room` and `--hide-disc` come through.
describe('practiceOptions', () => {
  it('keeps the defaults with no option', () => {
    const options = practiceOptions([])
    expect(options).toMatchObject({
      ...{ seed: 7, minutes: 120, client: 'stand-in', hideDisc: false },
      format: 'gen5ou',
    })
    expect(options.room).toBeUndefined()
    expect(options.frames).toMatch(/live-practice$/)
  })

  it('reads the room, the disc box and the others', () => {
    const args = ['--client', 'old', '--room', '7', '--hide-disc', '--seed', '8']
    const options = practiceOptions([...args, '--minutes', '90', '--frames', '/f'])
    expect(options).toEqual({
      frames: '/f',
      seed: 8,
      minutes: 90,
      client: 'old',
      format: 'gen5ou',
      room: roomOf('7', 'gen5ou'),
      hideDisc: true,
      insecure: false,
      team: 1,
    })
  })

  // Scene: the builder starts the practice run in Black 2's double (#199).
  it('plays the double with --format, and its room in that format', () => {
    expect(practiceOptions(['--format', 'gen5doublesou']).format).toBe('gen5doublesou')
    const options = practiceOptions(['--format', 'gen5doublesou', '--room', '4'])
    expect(options.room?.id).toBe('battle-gen5doublesou-4')
  })

  it('refuses a format Black 2 does not play', () => {
    for (const format of ['gen9ou', 'gen5ubers', ''])
      expect(() => practiceOptions(['--format', format])).toThrow(/--format takes gen5ou or gen5d/)
  })

  it('refuses a client or a room it does not know', () => {
    expect(() => practiceOptions(['--client', 'other'])).toThrow(/--client takes/)
    expect(() => practiceOptions(['--room', 'none'])).toThrow(/--room takes/)
  })
})

// Scene: the builder brings back a fault the player met: the pages over plain HTTP, the second
// sample team with Landorus-Therian in front, and three picks in place of a whole battle (#185).
describe('practiceOptions for a short run', () => {
  it('keeps a secure host, the first team, its first lead and the whole battle without them', () => {
    const options = practiceOptions([])
    expect(options).toMatchObject({ insecure: false, team: 1 })
    expect(options.lead).toBeUndefined()
    expect(options.turns).toBeUndefined()
  })

  it('reads --insecure, --team, --lead and --turns', () => {
    const args = ['--insecure', '--team', '2', '--lead', 'Landorus-Therian', '--turns', '3']
    expect(practiceOptions(args)).toMatchObject({
      insecure: true,
      team: 2,
      lead: 'Landorus-Therian',
      turns: 3,
    })
  })

  it('refuses a team or a count of turns that is no whole number from 1, by name', () => {
    for (const option of ['--team', '--turns'])
      for (const value of ['x', '0', '1.5', ''])
        expect(() => practiceOptions([option, value])).toThrow(
          new RegExp(`${option} takes a whole number from 1, not "${value}"`),
        )
  })
})

describe('sideOf', () => {
  const own = PRACTICE_TEAMS.filter((team) => team.format === 'gen5ou')
  const second = own[1]
  const names = second?.sets.map((set) => set.species) ?? []

  it('gives the team’s place in the list of all teams and the lead’s place in the team', () => {
    expect(sideOf(PRACTICE_TEAMS, 'gen5ou', 2, 'Landorus-Therian')).toEqual({
      at: PRACTICE_TEAMS.indexOf(second as (typeof own)[number]),
      lead: names.indexOf('Landorus-Therian'),
    })
    expect(sideOf(PRACTICE_TEAMS, 'gen5ou', 1, undefined)).toEqual({ at: 0, lead: 0 })
    expect(sideOf(PRACTICE_TEAMS, 'gen5ou', 2, 'landorustherian').lead).toBe(
      names.indexOf('Landorus-Therian'),
    )
  })

  // Scene: the practice run of a Random Battle, for which Showdown draws the team (#269).
  it('takes the random format’s place behind the teams, with no lead to pick', () => {
    expect(practiceOptions(['--format', 'gen5randombattle']).format).toBe('gen5randombattle')
    expect(sideOf(PRACTICE_TEAMS, 'gen5randombattle', 1, undefined)).toEqual({
      at: offeredTeams().findIndex((team) => team.format === 'gen5randombattle'),
      lead: [],
    })
    for (const [team, lead] of [
      [2, undefined],
      [1, 'Pikachu'],
    ] as const) {
      expect(() => sideOf(PRACTICE_TEAMS, 'gen5randombattle', team, lead)).toThrow(
        'gen5randombattle takes no --team and no --lead',
      )
    }
  })

  it('refuses a team the format does not have, with the teams there are', () => {
    expect(() => sideOf(PRACTICE_TEAMS, 'gen5ou', 3, undefined)).toThrow(
      `--team takes 1 to 2 in gen5ou, not 3: 1 is ${own[0]?.name ?? ''}; 2 is ${second?.name ?? ''}`,
    )
  })

  it('refuses a lead the team does not hold, with the species there are', () => {
    expect(() => sideOf(PRACTICE_TEAMS, 'gen5ou', 2, 'Pikachu')).toThrow(
      `--lead takes a species of the team, not "Pikachu": ${names.join(', ')}`,
    )
  })
})
