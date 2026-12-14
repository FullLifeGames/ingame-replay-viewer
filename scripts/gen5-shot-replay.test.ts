import { describe, expect, it } from 'vitest'

import {
  checkPicker,
  inPageOrder,
  pageQuery,
  replayShotOf,
  rowsVerdict,
  shotExit,
} from './gen5-shot-replay.ts'

// The shot scene of the page's own replay (#111): its command line, the check of the page's
// rows against the Node replay's, and the run's exit code. Every row here is invented.

const NOW = 1_000_000

describe('replayShotOf', () => {
  it('refuses --scene replay without a replay to play', () => {
    // Scene: someone starts the shot scene of the page's replay and forgets which one.
    expect(() => replayShotOf({ scene: 'replay', minutes: '90' }, NOW)).toThrow(
      '--scene replay takes --replay <id>.',
    )
  })

  it('gives the test replay, the marks file to compare with and the deadline', () => {
    const shot = replayShotOf(
      { scene: 'replay', replay: 'gen5ou-1', against: 'runs/r1.json', minutes: '45' },
      NOW,
    )
    expect(shot).toEqual({
      team: { from: 'replay', id: 'gen5ou-1', turns: undefined },
      against: 'runs/r1.json',
      deadlineMs: NOW + 45 * 60_000,
    })
  })

  it('takes the moment script’s rules for the id and the minutes', () => {
    expect(() => replayShotOf({ scene: 'replay', replay: 'Gen5 OU', minutes: '90' }, NOW)).toThrow(
      '--replay takes a test replay\'s id, lower-case letters and digits with single hyphens between them, not "Gen5 OU".',
    )
    expect(() => replayShotOf({ scene: 'replay', replay: 'gen5ou-1', minutes: '0' }, NOW)).toThrow(
      '--minutes takes a positive number, not "0".',
    )
  })

  it('refuses a save, since the replay plays from power-on with no save', () => {
    const values = { scene: 'replay', replay: 'gen5ou-1', minutes: '90', save: 'route.sav' }
    expect(() => replayShotOf(values, NOW)).toThrow(
      '--save is refused with --scene replay: the replay plays from power-on with no save.',
    )
  })

  it('gives nothing for another scene and refuses the replay’s options there', () => {
    expect(replayShotOf({ scene: 'boot', minutes: '90' }, NOW)).toBeUndefined()
    expect(() => replayShotOf({ scene: 'boot', replay: 'gen5ou-1', minutes: '90' }, NOW)).toThrow(
      '--replay and --against are for --scene replay alone.',
    )
    expect(() => replayShotOf({ scene: 'boot', against: 'r1.json', minutes: '90' }, NOW)).toThrow(
      '--replay and --against are for --scene replay alone.',
    )
  })
})

describe('pageQuery', () => {
  it('asks the page for a frame every 30 frames while a block waits in the replay scene', () => {
    // Scene: the shot's marks compare with the run script's, which marks every 30 frames.
    expect(pageQuery({ threads: false, replay: true })).toBe('?every=30')
    expect(pageQuery({ threads: true, replay: true })).toBe('?threads=1&every=30')
  })

  it('keeps the other scenes’ addresses', () => {
    expect(pageQuery({ threads: false, replay: false })).toBe('')
    expect(pageQuery({ threads: true, replay: false })).toBe('?threads=1')
  })
})

// #204: the page lists the rows that hold nothing to show in a closed part under the others, so
// the Node replay's rows are compared in the page's order: the shown rows, then the apart ones.
describe('inPageOrder', () => {
  it('puts the rows that hold nothing last, each part in line order', () => {
    const rows = ['1 gap', '2 shown', '3 gap', '4 shown']
    expect(inPageOrder(rows, (row) => row.endsWith('gap'))).toEqual([
      '2 shown',
      '4 shown',
      '1 gap',
      '3 gap',
    ])
  })

  it('keeps every row', () => {
    expect(inPageOrder(['a', 'b'], () => true)).toEqual(['a', 'b'])
    expect(inPageOrder(['a', 'b'], () => false)).toEqual(['a', 'b'])
    expect(inPageOrder([], () => true)).toEqual([])
  })
})

describe('rowsVerdict', () => {
  const node = [
    'Line 3, chat, or someone joining or leaving: |c|a|hi',
    'Line 9, a line the game neither prints nor plays: |-weather|Sun',
  ]

  it('agrees when the page lists every row of the Node replay in its order', () => {
    expect(rowsVerdict([...node], node)).toEqual({
      agree: true,
      lines: ["rows: all 2 agree with the Node replay's"],
    })
  })

  it('fails on a row the page lacks', () => {
    // Scene: the page drops a fallback that the backend lists.
    expect(rowsVerdict(node.slice(0, 1), node)).toEqual({
      agree: false,
      lines: [
        "rows: 1 on the page, 2 in the Node replay's list",
        "row 2: missing on the page, the Node replay's: Line 9, a line the game neither prints nor plays: |-weather|Sun",
      ],
    })
  })

  it('fails on a row that differs, naming both texts', () => {
    const page = [node[0] ?? '', 'Line 9, a line the game neither prints nor plays: |-weather|Rain']
    expect(rowsVerdict(page, node)).toEqual({
      agree: false,
      lines: [
        'rows: 1 of 2 differ',
        "row 2: Line 9, a line the game neither prints nor plays: |-weather|Rain on the page, the Node replay's: Line 9, a line the game neither prints nor plays: |-weather|Sun",
      ],
    })
  })

  it('fails on a row the Node replay lacks', () => {
    const page = [...node, 'Line 11, chat, or someone joining or leaving: |c|b|gg']
    expect(rowsVerdict(page, node)).toEqual({
      agree: false,
      lines: [
        "rows: 3 on the page, 2 in the Node replay's list",
        'row 3: Line 11, chat, or someone joining or leaving: |c|b|gg on the page, none in the Node replay',
      ],
    })
  })
})

// Scene: the run reads the picker's options in Chromium before it picks the replay (#139); a
// page that offers another list than replayOptions() fails the run by name.
describe('checkPicker', () => {
  const offered = [
    { value: '', text: 'None: start the game only' },
    { value: 'gen1ou-1', text: 'Gen 1 OU: a vs b (1)' },
    { value: 'gen5ou-2', text: 'Gen 5 OU: c vs d (2)' },
  ]

  it('passes when the page offers every option of replayOptions() in its order', () => {
    expect(() => {
      checkPicker(offered, offered)
    }).not.toThrow()
  })

  it('fails on an option the page lacks, naming the first that differs', () => {
    const page = [offered[0], offered[2]].filter((one) => one !== undefined)
    expect(() => {
      checkPicker(page, offered)
    }).toThrow(
      'the picker offers 2 options on the page and 3 in replayOptions(); option 2 is "Gen 5 OU: c vs d (2)" (gen5ou-2) on the page and "Gen 1 OU: a vs b (1)" (gen1ou-1) in replayOptions()',
    )
  })

  it('fails on an option whose label differs', () => {
    const page = offered.map((one) =>
      one.value === 'gen5ou-2' ? { ...one, text: 'Gen 5 OU: c vs e (2)' } : one,
    )
    expect(() => {
      checkPicker(page, offered)
    }).toThrow(
      'the picker offers 3 options on the page and 3 in replayOptions(); option 3 is "Gen 5 OU: c vs e (2)" (gen5ou-2) on the page and "Gen 5 OU: c vs d (2)" (gen5ou-2) in replayOptions()',
    )
  })

  it('names an option past the end of a list as none', () => {
    expect(() => {
      checkPicker(offered.slice(0, 1), offered.slice(0, 2))
    }).toThrow(
      'option 2 is none on the page and "Gen 1 OU: a vs b (1)" (gen1ou-1) in replayOptions()',
    )
  })
})

describe('shotExit', () => {
  it('gives 0 only for an ended play whose rows and marks agree', () => {
    const ok = { phase: 'ended', status: 'done', rows: true, marks: true } as const
    expect(shotExit(ok)).toBe(0)
    expect(shotExit({ ...ok, phase: 'failed', status: 'failed' })).toBe(1)
    expect(shotExit({ ...ok, phase: 'play', status: 'running' })).toBe(1)
    expect(shotExit({ ...ok, phase: undefined })).toBe(1)
    expect(shotExit({ ...ok, rows: false })).toBe(1)
    expect(shotExit({ ...ok, marks: false })).toBe(1)
  })
})
