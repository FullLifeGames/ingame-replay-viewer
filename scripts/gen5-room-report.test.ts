import { describe, expect, it } from 'vitest'

import { ranCore, ROOM_CHECKS, RoomReport, wantedChecks } from './gen5-room-report'

function report() {
  const lines: string[] = []
  const made = new RoomReport((line) => lines.push(line))
  return { made, lines }
}

describe("the report of the run in Showdown's battle room (#247)", () => {
  it('passes when every wanted check passed', () => {
    const { made, lines } = report()
    made.check('menu', true, '140 s after the press')
    expect(made.end(['menu'])).toBe(0)
    expect(lines).toContain(`PASS menu: ${ROOM_CHECKS.menu} (140 s after the press)`)
    expect(lines.at(-1)).toBe('the run passed')
  })

  it('misses a wanted check the run never came to', () => {
    const { made, lines } = report()
    expect(made.end(['menu', 'end'])).toBe(1)
    expect(lines).toContain(`MISS end: ${ROOM_CHECKS.end} (the run did not come to it)`)
    expect(lines.at(-1)).toBe('the run failed: 2 missed')
  })

  // Scene: the frame's page loaded a second time at turn 2, and the count is right at turn 3.
  it('keeps a miss when a later look at the same check passes', () => {
    const { made } = report()
    made.check('loads', false, '2 loads')
    made.check('loads', true, '1 load')
    expect(made.end(['loads'])).toBe(1)
  })

  // Scene: no Terastallization is planned, the game picks one all the same, and the log lacks it.
  it('fails on a check that missed though the run did not want it', () => {
    const { made, lines } = report()
    made.check('menu', true, '140 s after the press')
    made.check('kept', false, 'the store is empty')
    expect(made.end(['menu'])).toBe(1)
    expect(lines).toContain(`MISS kept: ${ROOM_CHECKS.kept} (the store is empty)`)
  })

  it('fails on a miss of the shared steps, and not on a note or a check without a verdict', () => {
    const { made, lines } = report()
    made.open('sound', 'this machine has no sound device')
    made.note('after the Cancel the line reads ""')
    expect(made.end(['sound'])).toBe(0)
    expect(lines.filter((line) => line.startsWith('NOTE'))).toHaveLength(2)
    made.misses.push('t2: no choice after the taps')
    expect(made.end(['sound'])).toBe(1)
  })

  it('wants only what the turns can show', () => {
    const both = (turns: number) => wantedChecks({ turns, view: 'both', format: 'gen5ou' })
    expect(both(5)).toEqual(
      expect.arrayContaining(['tapMove', 'ownStands', 'stressTurn', 'stands', 'secondView']),
    )
    // Turn 1 is a pick on Showdown, whose turn the run times in both views (#262).
    expect(both(1)).toEqual(expect.arrayContaining(['ownStands', 'ownLine', 'turnStart']))
    expect(both(1)).not.toContain('tapMove')
    expect(both(2)).toContain('tapMove')
    expect(both(3)).not.toContain('keyMove')
    expect(both(4)).toContain('keyMove')
    expect(both(1)).toContain('second')
    expect(both(5).filter((name) => name.startsWith('top'))).toEqual([])
  })

  it('wants the checks of the top screen, and none of the taps’ scenes there', () => {
    const top = (turns: number) => wantedChecks({ turns, view: 'top', format: 'gen5ou' })
    const scenes = [
      'topPlace',
      'topShut',
      'topMove',
      'topCancel',
      'topForced',
      'topSwitch',
      'turnStart',
      'bothAndBack',
      'fullScreen',
    ]
    expect(top(5)).toEqual(expect.arrayContaining([...scenes, 'secondView', 'second', 'close']))
    for (const name of ['tapMove', 'ownStands', 'stressMenu', 'topDouble', 'stands']) {
      expect(top(5)).not.toContain(name)
    }
    expect(top(1)).toContain('topMove')
    for (const name of ['topShut', 'topCancel', 'topForced', 'topSwitch', 'fullScreen']) {
      expect(top(1)).not.toContain(name)
    }
  })

  it('wants of a double both places’ picks and one battle', () => {
    const wanted = wantedChecks({ turns: 2, view: 'top', format: 'gen5doublesou' })
    expect(wanted).toEqual(
      expect.arrayContaining(['topDouble', 'turnStart', 'topPlace', 'parties', 'close']),
    )
    for (const name of ['topMove', 'topForced', 'second', 'secondView']) {
      expect(wanted).not.toContain(name)
    }
  })

  // Scene: the runs of the larger frame make no pick, so they name no turn and no party (#268).
  it('wants of a run of the larger frame its own checks, the speed at a ratio of 1 alone', () => {
    const large = { turns: 5, view: 'top', format: 'gen5ou', large: true } as const
    const one = wantedChecks({ ...large, ratio: 1 })
    expect(one).toEqual(
      expect.arrayContaining(['largeGrown', 'largeCanvas', 'largeScreen', 'largeSpeed', 'close']),
    )
    expect(one).not.toContain('turns')
    expect(one).not.toContain('parties')
    expect(wantedChecks({ ...large, ratio: 1.25 })).not.toContain('largeSpeed')
    expect(wantedChecks({ ...large, large: false })).not.toContain('largeGrown')
  })

  // Scene: a run with a reload of Showdown's tab plays no other scene and no second battle (#260).
  it('wants of a run with a reload its own checks, in a single and a double', () => {
    for (const format of ['gen5ou', 'gen5doublesou'] as const) {
      const wanted = wantedChecks({ turns: 5, view: 'top', format, reload: 4 })
      expect(wanted).toEqual(
        expect.arrayContaining([
          'reloadButton',
          'reloadStands',
          'reloadWords',
          'reloadSilent',
          'reloadBack',
          'reloadPick',
          'reloadParties',
          'reloadGame',
          'reloadTop',
          'loads',
          'parties',
          'sound',
          'close',
        ]),
      )
      for (const name of ['second', 'topMove', 'topDouble', 'fullScreen']) {
        expect(wanted).not.toContain(name)
      }
    }
    const plain = wantedChecks({ turns: 5, view: 'top', format: 'gen5ou' })
    expect(plain.filter((name) => name.startsWith('reload'))).toEqual([])
  })
})

// Scene (#266): the frame's request for our core fails, and the game plays on the published one.
describe('ranCore', () => {
  const line = (core: string) => `Black 2 speed: not measured yet; ${core}; speed cap on`

  it('passes on the core the page was built with alone', () => {
    const own = line('plain core, our own build')
    const published = line('plain core, EmulatorJS build')
    expect(ranCore(own, true).ok).toBe(true)
    expect(ranCore(published, false).ok).toBe(true)
    expect(ranCore(own, false).ok).toBe(false)
    expect(ranCore(published, true)).toEqual({
      ok: false,
      saw: 'plain core, EmulatorJS build; the page holds plain core, our own build',
    })
    for (const other of ['legacy core, EmulatorJS build', 'no core yet', 'speed cap off'])
      expect(ranCore(line(other), false).ok).toBe(false)
  })

  it('is wanted in every run', () => {
    expect(wantedChecks({ turns: 1, view: 'top', format: 'gen5doublesou' })).toContain('core')
  })
})

describe('the checks of a Random Battle in the room (#269)', () => {
  const of = (more: { whole?: boolean; reload?: number; format: 'gen5ou' | 'gen5randombattle' }) =>
    wantedChecks({ turns: 5, view: 'top', ...more })

  it('wants of a whole battle the foes, the words and no scene of the other runs', () => {
    const wanted = of({ format: 'gen5randombattle', whole: true })
    expect(wanted).toEqual(expect.arrayContaining(['foes', 'words', 'parties', 'end', 'close']))
    for (const name of ['topMove', 'second', 'reloadButton']) expect(wanted).not.toContain(name)
  })

  it('wants them beside the reload’s own, in a Random Battle alone', () => {
    expect(of({ format: 'gen5randombattle', reload: 4 })).toEqual(
      expect.arrayContaining(['foes', 'words', 'reloadButton', 'reloadParties']),
    )
    expect(of({ format: 'gen5ou', reload: 4 })).not.toContain('foes')
  })
})

describe('the checks of the run in a low window (#270)', () => {
  const low = (client: 'old' | 'new') =>
    wantedChecks({ turns: 5, view: 'top', format: 'gen5ou', low: true, client })

  it('wants the growth, the press and the standing pick of the new client', () => {
    expect(low('new')).toEqual(
      expect.arrayContaining(['lowGrown', 'lowFlash', 'lowWords', 'lowLine', 'lowList']),
    )
    expect(low('new')).toEqual(expect.arrayContaining(['lowPicked', 'end', 'close', 'parties']))
    expect(low('new').filter((name) => /^(lowBoth|lowGame|second|top)/.test(name))).toEqual([])
  })

  it('wants both screens and a pick in the game of the old client', () => {
    expect(low('old').filter((name) => name.startsWith('low'))).toEqual(['lowBoth', 'lowGame'])
  })
})

describe('the checks of the run with the sceneries (#273)', () => {
  const sceneries = (format: 'gen5ou' | 'gen5doublesou') =>
    wantedChecks({ turns: 5, view: 'top', format, scenery: true })
  const both = ['sceneryNew', 'sceneryChange', 'sceneryUnchanged', 'scenerySame', 'sceneryForget']

  it('wants of a single the whole walk, each change, each end of a walk and the next battle', () => {
    const own = sceneries('gen5ou').filter((name) => name.startsWith('scenery'))
    const more = ['Walk', 'Lift', 'Pick', 'List', 'Air', 'Second', 'Stop', 'Alone', 'Back', 'Cut']
    expect(own.sort()).toEqual(
      [...both, ...more.map((name) => `scenery${name}`), 'sceneryEnd'].sort(),
    )
    expect(sceneries('gen5ou')).toEqual(expect.arrayContaining(['parties', 'sound', 'close']))
    expect(sceneries('gen5ou')).not.toContain('second')
  })

  it('wants of a double the walk without a file and the one that the turn cuts', () => {
    const own = sceneries('gen5doublesou').filter((name) => name.startsWith('scenery'))
    expect(own.sort()).toEqual([...both, 'sceneryCut'].sort())
  })
})
