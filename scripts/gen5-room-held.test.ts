// The judging of the battle room's run at a held knock-out in Black 2 (#267): Blue's team, the pick
// that knocks out its lead in the simulator, the line's verdict, the option and the checks.
import { Teams, TeamValidator } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { LiveGame } from '../src/gen5/backend/live-testing'
import { PRACTICE_FORMAT } from '../src/web/practice/live-names'
import { PICK_WAITS } from '../src/web/practice/live-said'
import { HELD_FOE, HELD_SETS, type Sample, waitVerdict } from './gen5-room-held'
import { roomOptions } from './gen5-room-options'
import { heldPick } from './gen5-room-picks'
import { wantedChecks } from './gen5-room-report'
import { PRACTICE_TEAMS } from './live-teams'

const PLAYS = 'Black 2 plays your battle.'
const at = (status: string, line = '', phase = 'playing'): Sample => ({ phase, status, line })

describe('the line of a run at a held knock-out', () => {
  const verdict = (samples: readonly Sample[]) => waitVerdict(samples, PICK_WAITS).ok
  const menu = at('running', '', 'menu')
  const round = at('running', PLAYS)
  const stands = at('done', PICK_WAITS)

  it('passes a line that comes once the turn has played', () => {
    expect(verdict([menu, round, at('done'), stands])).toBe(true)
  })

  it('misses a line that stands while blocks still play, or wait to', () => {
    expect(verdict([menu, round, at('running', PICK_WAITS), stands])).toBe(false)
    expect(verdict([menu, round, at('queued', PICK_WAITS), stands])).toBe(false)
  })

  it('misses a line that never comes or does not stay', () => {
    expect(verdict([menu, round, at('done')])).toBe(false)
    expect(verdict([menu, round, stands, at('done')])).toBe(false)
  })

  it('misses a run that never saw the turn play', () => {
    expect(verdict([menu, stands])).toBe(false)
    expect(verdict([])).toBe(false)
  })
})

describe('the team of Blue in the run', () => {
  it('passes the format, and stands at level 1', () => {
    expect(new TeamValidator(PRACTICE_FORMAT).validateTeam(Teams.unpack(HELD_FOE.team))).toBeNull()
    expect(HELD_SETS.map(({ level }) => level)).toEqual([1, 1, 1, 1, 1, 1])
  })

  // The run's server rolls its own seed, so the pick has to knock out whatever it rolls.
  it.each(['1,2,3,4', '5,6,7,8', '9,10,11,12'] as const)(
    'loses its lead to the run’s pick at turn 1, seed %s',
    (seed) => {
      const red = PRACTICE_TEAMS.find(({ format }) => format === PRACTICE_FORMAT)
      const teams = { p1: [...(red?.sets ?? [])], p2: [...HELD_SETS] }
      const game = new LiveGame(teams, 'gen5customgame', seed)
      for (const player of ['p1', 'p2'] as const) game.battle.choose(player, 'team 1')
      game.battle.sendUpdates()
      const { request } = game.live.p1
      if (request === undefined) throw new Error('no request')
      game.battle.choose('p1', heldPick(request).choice)
      game.battle.choose('p2', 'move 1')
      game.battle.sendUpdates()
      expect(game.live.p1.log).toContain('|faint|p2a: ')
      expect(game.live.p1.request?.requestType).toBe('wait')
    },
  )
})

describe('the option --held', () => {
  const of = (args: string) => () => roomOptions(args.split(' '))

  it('asks for the run at a held knock-out', () => {
    expect(roomOptions(['--held']).held).toBe(true)
    expect(roomOptions([]).held).toBe(false)
  })

  it.each(['--view both', '--turns 3', '--pace', '--reload 4'])('takes no %s', (other) => {
    expect(of(`--held ${other}`)).toThrow('--held plays its own pick')
  })

  it('plays a single', () => {
    expect(of('--held --format gen5doublesou')).toThrow('--held plays gen5ou alone')
  })
})

describe('the checks of the run at a held knock-out', () => {
  const HELD = ['heldKo', 'heldWords', 'heldNext'] as const
  const options = { turns: 5, view: 'top', format: 'gen5ou' } as const

  it('are its own, with the places of the bar, and no other run wants them', () => {
    const held = wantedChecks({ ...options, held: true })
    expect(held).toEqual(expect.arrayContaining([...HELD, 'topPlace', 'end', 'close']))
    expect(held).not.toContain('topMove')
    for (const name of HELD) expect(wantedChecks(options)).not.toContain(name)
  })
})
