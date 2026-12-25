import { describe, expect, it } from 'vitest'

import { Gen9Game } from '../src/gen3/live-sim-testing'
import { LIVE_TEAMS, LiveGame } from '../src/gen5/backend/live-testing'
import type { Player } from '../src/script/types'
import { madeOf, marksOf, saidOf, shownIn, standing } from './live-room-log'
import { practicePick, practicePrng } from './gen5-live-practice-picks'
import { PRACTICE_TEAMS } from './live-teams'

const LOG = [
  '|turn|1',
  '|move|p2a: Tyranitar|Pursuit|p1a: Star',
  '|move|p1a: Star|Hidden Power|p2a: Tyranitar',
  '|upkeep',
  '|turn|2',
  '|switch|p1a: Ferrothorn|Ferrothorn, M|100/100',
  '|move|p2a: Tyranitar|Fire Punch|p1a: Ferrothorn',
  '|turn|3',
  '|cant|p1a: Ferrothorn|flinch',
  '|turn|4',
  '|move|p2a: Tyranitar|Fire Punch|p1a: Ferrothorn',
  '|faint|p1a: Ferrothorn',
  '|',
  '|switch|p1a: Star|Starmie|100/100',
  '|turn|5',
  '|move|p2a: Tyranitar|Fire Punch|p1a: Star',
]

describe('what Showdown’s log shows of a pick (#247)', () => {
  it('reads the player’s own first act of the turn', () => {
    expect(shownIn(LOG, 1, 'p1')).toEqual({ kind: 'move', name: 'Hidden Power' })
    expect(shownIn(LOG, 1, 'p2')).toEqual({ kind: 'move', name: 'Pursuit' })
    expect(shownIn(LOG, 2, 'p1')).toEqual({ kind: 'switch', name: 'Ferrothorn' })
  })

  it('names why no line shows it, and never takes the switch after a faint for the pick', () => {
    expect(shownIn(LOG, 3, 'p1')).toEqual({ kind: 'none', why: 'could not move (flinch)' })
    expect(shownIn(LOG, 4, 'p1')).toEqual({ kind: 'none', why: 'fainted before its move' })
    expect(shownIn(['|turn|1', '|win|Blue'], 1, 'p1')).toEqual({
      kind: 'none',
      why: 'no line of its own',
    })
  })

  it('waits while the turn has not shown it', () => {
    expect(shownIn(LOG, 5, 'p1')).toBeUndefined()
    expect(shownIn(LOG, 6, 'p1')).toBeUndefined()
  })

  it('compares the kind and the name, Hidden Power without its type', () => {
    const power = { kind: 'move', name: 'Hidden Power Fire 70' } as const
    expect(standing(power, { kind: 'move', name: 'Hidden Power' })).toBe('as made')
    expect(standing(power, { kind: 'move', name: 'Toxic' })).toBe('other')
    expect(standing({ kind: 'move', name: 'Toxic' }, { kind: 'move', name: 'Hidden Power' })).toBe(
      'other',
    )
    expect(standing(power, { kind: 'none', why: 'could not move (flinch)' })).toBe('unseen')
    expect(saidOf({ kind: 'switch', name: 'Starmie' })).toBe('switch Starmie')
  })
})

// Scene: Emerald's page hands out its choice with the request's number behind it, Black 2's without.
describe('what a choice names in its request (#247, #248)', () => {
  const game = new LiveGame(LIVE_TEAMS)
  for (const player of ['p1', 'p2'] as const) game.battle.choose(player, 'default')
  game.battle.sendUpdates()
  const { request } = game.live.p1
  if (request?.requestType !== 'move') throw new Error('no request for a move')

  it.each(['', '|4'])('names the move and the Pokémon, with "%s" behind the choice', (number) => {
    const [, second] = request.active[0]?.moves ?? []
    expect(madeOf(request, `move 2${number}`)).toEqual({ kind: 'move', name: second?.name })
    expect(madeOf(request, `switch 3${number}`)).toEqual({
      kind: 'switch',
      name: request.side.pokemon[2]?.speciesForme,
    })
  })

  it('refuses a place the request does not have', () => {
    expect(() => madeOf(request, 'move 9|4')).toThrow('the request holds no move 9|4')
  })
})

// Scene: both players pick by a seed in Showdown's simulator, and each pick is read back from the log.
describe('a battle of the simulator', () => {
  it('shows every pick as made, or says why none shows', () => {
    const game = new LiveGame(LIVE_TEAMS)
    const prng = practicePrng(7)
    const players: readonly Player[] = ['p1', 'p2']
    for (const player of players) game.battle.choose(player, 'default')
    game.battle.sendUpdates()
    const got = { 'as made': 0, other: 0, unseen: 0 }
    for (let round = 0; round < 40 && !game.battle.ended; round += 1) {
      const turn = game.battle.turn
      const isTurn = game.battle.requestState === 'move'
      const made = players.flatMap((player) => {
        const { request } = game.live[player]
        if (request === undefined || request.requestType === 'wait') return []
        const { choice } = practicePick(request, prng)
        const named = isTurn ? [{ player, made: madeOf(request, choice) }] : []
        expect(game.battle.choose(player, choice)).toBe(true)
        return named
      })
      game.battle.sendUpdates()
      const log = game.live.p2.log.split('\n')
      for (const each of made) {
        const shown = shownIn(log, turn, each.player)
        if (shown !== undefined) got[standing(each.made, shown)] += 1
      }
    }
    expect(got.other).toBe(0)
    expect(got['as made']).toBeGreaterThan(20)
  })
})

// Scene: in a double each place has its own lines, and a move its target and its Tera (#251).
describe('what Showdown’s log shows of a double’s places', () => {
  const log = [
    '|turn|1',
    '|switch|p1a: Rillaboom|Rillaboom, M|100/100',
    '|-terastallize|p1b: Clefable|Water',
    '|move|p1b: Clefable|Moonblast|p2a: Kingambit',
    '|move|p2a: Kingambit|Sucker Punch|p1b: Clefable',
    '|turn|2',
  ]

  it('reads each place by its letter', () => {
    expect(shownIn(log, 1, 'p1a')).toEqual({ kind: 'switch', name: 'Rillaboom' })
    expect(shownIn(log, 1, 'p1b')).toEqual({ kind: 'move', name: 'Moonblast' })
  })

  it('says whom the place’s move aimed at and whether it terastallized', () => {
    expect(marksOf(log, 1, { side: 'p1', name: 'Clefable' })).toEqual({
      target: 'p2a: Kingambit',
      tera: true,
    })
    expect(marksOf(log, 1, { side: 'p1a' })).toEqual({ target: undefined, tera: false })
  })

  // A `[still]` move line names no target. The `-anim` line behind it does, where one is played.
  it.each([
    {
      name: 'Solar Beam fired in the sun',
      lines: [
        '|move|p1a: Charizard|Solar Beam||[still]',
        '|-anim|p1a: Charizard|Solar Beam|p2a: Venusaur',
        '|-damage|p2a: Venusaur|40/100',
      ],
      target: 'p2a: Venusaur',
    },
    {
      name: 'a charging turn',
      lines: [
        '|move|p1a: Charizard|Solar Beam||[still]',
        '|-prepare|p1a: Charizard|Solar Beam',
        '|-anim|p1b: Venusaur|Solar Beam|p2a: Kingambit',
      ],
      target: undefined,
    },
    {
      name: 'a failed move',
      lines: ['|move|p1a: Charizard|Sucker Punch||[still]', '|-fail|p1a: Charizard'],
      target: undefined,
    },
    {
      name: 'a missed move',
      lines: [
        '|move|p1a: Charizard|Heat Wave|p2a: Venusaur|[miss]',
        '|-miss|p1a: Charizard|p2a: Venusaur',
      ],
      target: 'p2a: Venusaur',
    },
    {
      name: 'a blocked move',
      lines: ['|move|p1a: Charizard|Air Slash|p2a: A', '|-activate|p2a: A|move: Protect'],
      target: 'p2a: A',
    },
    {
      name: 'a move with no one left to aim at',
      lines: ['|move|p1a: Charizard|Air Slash|null|[notarget]', '|-fail|p1a: Charizard'],
      target: undefined,
    },
  ])('reads the aim of $name', ({ lines, target }) => {
    expect(marksOf(['|turn|1', ...lines, '|turn|2'], 1, { side: 'p1a' }).target).toBe(target)
  })

  it('follows a Pokémon by its name to the other place, past Ally Switch', () => {
    const swapped = ['|turn|2', '|swap|p1a: Cresselia|1', '|move|p1a: Clefable|Moonblast|p2a: A']
    const by = { side: 'p1', name: 'Clefable' }
    expect(shownIn(swapped, 2, by)).toEqual({ kind: 'move', name: 'Moonblast' })
    expect(shownIn(swapped, 2, { side: 'p1b' })).toBeUndefined()
  })

  it('names what a place’s words pick, the move by the place and the switch by its row', () => {
    const request = {
      requestType: 'move',
      active: [{ moves: [{ name: 'Fake Out' }] }, { moves: [{ name: 'Moonblast' }] }],
      side: { pokemon: [{ speciesForme: 'Incineroar' }, { speciesForme: 'Clefable' }] },
    } as unknown as Parameters<typeof madeOf>[0]
    expect(madeOf(request, 'move 1 2 terastallize', 1)).toEqual({ kind: 'move', name: 'Moonblast' })
    expect(madeOf(request, 'switch 2', 0)).toEqual({ kind: 'switch', name: 'Clefable' })
  })
})

/** A battle of the format's sample teams at turn 1, after p1's pick `team` at Team Preview. */
function atFirstTurn(format: string, team: string) {
  const [near, far] = PRACTICE_TEAMS.filter((each) => each.format === format)
  const game = new Gen9Game({ p1: [...(near?.sets ?? [])], p2: [...(far?.sets ?? [])] }, format)
  expect(game.offer('p1', team)).toBe(true)
  game.offer('p2', 'default')
  const { request } = game.live.p1
  if (request?.requestType !== 'move') throw new Error('no request for a move')
  return { game, request }
}

// Scene: the log names a Z-Move, and a status one with "Z-" before the move, not the move that the
// word picks (#252).
describe('what a Z-Move’s word names', () => {
  it.each([
    { format: 'gen9nationaldex', team: 'team 2', word: 'move 1 zmove', name: 'Tectonic Rage' },
    { format: 'gen9nationaldex', team: 'team 3', word: 'move 1 zmove', name: 'Z-Moonlight' },
    {
      format: 'gen9nationaldexdoubles',
      team: 'team 13',
      word: 'move 2 1 zmove',
      name: 'Twinkle Tackle',
    },
    {
      format: 'gen9nationaldexdoubles',
      team: 'team 13',
      word: 'move 1 zmove',
      name: 'Z-Moonlight',
    },
  ])('$name in $format stands as made', ({ format, team, word, name }) => {
    const { game, request } = atFirstTurn(format, team)
    const place = request.active.length - 1
    const made = madeOf(request, word, place)
    expect(made).toEqual({ kind: 'move', name })
    expect(game.offer('p1', place === 0 ? word : `move 4, ${word}`)).toBe(true)
    game.offer('p2', 'default')
    const by = { side: 'p1', name: request.side.pokemon[place]?.name }
    const shown = shownIn(game.live.p1.log.split('\n'), 1, by)
    expect(shown && standing(made, shown)).toBe('as made')
  })
})
