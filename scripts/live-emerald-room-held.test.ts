// The judging of the battle room's run at held knock-outs (#265), its team of Blue's, its options
// and its checks.
import { Teams, TeamValidator } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { runOptions } from './live-emerald-practice-options'
import { RELOAD_RUN, wantedChecks, HELD_RUN } from './live-emerald-room-checks'
import {
  foeFainted,
  HELD_FOE,
  HELD_SETS,
  type Sample,
  stillAt,
  waitVerdict,
} from './live-emerald-room-held'
import { ReportOf } from './live-room-report'

const WAITS = 'Waiting for the other player to pick a Pokémon.'
const PLAYS = 'Emerald plays your battle.'
const at = (done: number, line = PLAYS, total = 12): Sample => ({ done, total, line })

describe('the wait line of a run at a held knock-out', () => {
  const verdict = (samples: readonly Sample[]) => waitVerdict(samples, WAITS).ok

  it('passes a line that comes once the game has played all it holds', () => {
    expect(verdict([at(4), at(9), at(12), at(12, WAITS)])).toBe(true)
  })

  it('misses a line that says the wait while the move still plays', () => {
    expect(verdict([at(4), at(9, WAITS), at(12, WAITS)])).toBe(false)
  })

  it('misses a line that never says the wait', () => {
    expect(verdict([at(4), at(12)])).toBe(false)
  })

  // The line comes inside the last animation, and the game stays there for the length of a look.
  it('misses a line that says the wait before the game has played all it holds', () => {
    expect(verdict([at(19, PLAYS, 31), at(20, PLAYS, 31), at(21, WAITS, 31)])).toBe(false)
  })

  it('misses a wait said before the part arrived', () => {
    expect(verdict([at(4, WAITS, 4), at(9), at(12, WAITS)])).toBe(false)
  })

  it('misses a run that never saw the game play', () => {
    expect(verdict([at(12, WAITS)])).toBe(false)
    expect(verdict([])).toBe(false)
  })

  // The run takes its first sample before the pick.
  it('does not take the sample before the pick as the game at play', () => {
    expect(verdict([at(19, PLAYS, 19), at(31, WAITS, 31)])).toBe(false)
  })
})

describe('the rule for a game that stands', () => {
  const since = { done: 21, frame: 1000 }
  const after = (frames: number, line = PLAYS, done = 21, total = 21) =>
    stillAt(since, { done, total, frame: 1000 + frames, line })

  it('takes 120 frames under the wait line', () => {
    expect(after(119, WAITS).stands).toBe(false)
    expect(after(120, WAITS).stands).toBe(true)
  })

  // A move's animation is one instruction, so no new one comes while it plays.
  it('does not take an animation longer than 120 frames for standing', () => {
    expect(after(121).stands).toBe(false)
    expect(after(600).stands).toBe(false)
  })

  it('does not take the game as standing while it holds more, whatever the line says', () => {
    expect(after(120, WAITS, 21, 31).stands).toBe(false)
    expect(after(899, WAITS, 21, 31).stands).toBe(false)
  })

  it('takes 900 frames without the line or short of the end, so the checks can say why', () => {
    expect(after(899).stands).toBe(false)
    expect(after(900).stands).toBe(true)
    expect(after(900, WAITS, 21, 31).stands).toBe(true)
  })

  it('counts anew from each instruction', () => {
    expect(after(500, WAITS, 22, 22)).toMatchObject({
      since: { done: 22, frame: 1500 },
      stands: false,
    })
  })
})

describe('a faint of the foe in the log', () => {
  const lines = ['|faint|p2a: Magikarp', '|turn|2', '|faint|p1a: Great Tusk']

  it('counts the lines after the pick alone', () => {
    expect(foeFainted(lines, 0)).toBe(true)
    expect(foeFainted(lines, 1)).toBe(false)
  })
})

describe('the team of Blue in the run', () => {
  it('passes the format, and stands at level 1', () => {
    expect(new TeamValidator('gen9ou').validateTeam(Teams.unpack(HELD_FOE.team))).toBeNull()
    expect(HELD_SETS.map(({ level }) => level)).toEqual([1, 1, 1, 1, 1, 1])
  })
})

describe('the option --held', () => {
  const of = (args: string) => () => runOptions(args.split(' '))

  it('asks for the run at held knock-outs in the battle room', () => {
    expect(runOptions('--frames out --room --held'.split(' ')).room?.held).toBe(true)
    expect(runOptions('--frames out --room'.split(' ')).room?.held).toBeUndefined()
  })

  it('needs the room, gen9ou and no other shape of run', () => {
    expect(of('--frames out --held')).toThrow('need --room')
    expect(of('--frames out --room --held --whole')).toThrow('without --whole and --reload')
    expect(of('--frames out --room --held --reload 3')).toThrow('without --whole and --reload')
    expect(of('--frames out --room --held --format gen9doublesou')).toThrow('gen9ou alone')
  })
})

describe('the checks of the run at held knock-outs', () => {
  const HELD = ['heldKo', 'heldWords', 'heldNext', 'heldReload', 'heldReloadNext'] as const

  it('are its own, and no other run wants them', () => {
    expect(HELD_RUN).toEqual(expect.arrayContaining([...HELD]))
    for (const name of HELD) expect([...wantedChecks(true), ...RELOAD_RUN]).not.toContain(name)
  })

  it('fail a run that never stood at a knock-out or never reloaded', () => {
    const names = Object.fromEntries(HELD_RUN.map((name) => [name, name])) as Record<string, string>
    const report = new ReportOf(names, () => undefined)
    for (const name of HELD_RUN) if (!name.startsWith('held')) report.check(name, true, 'ran')
    expect(report.end(HELD_RUN)).toBe(1)
  })
})
