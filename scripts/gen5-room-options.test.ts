import { describe, expect, it } from 'vitest'

import { roomOptions } from './gen5-room-options'

describe("the options of the run in Showdown's battle room (#247)", () => {
  it('plays every scene in Firefox with the old client by default', () => {
    expect(roomOptions([])).toMatchObject({
      browser: 'firefox',
      client: 'old',
      view: 'top',
      format: 'gen5ou',
      turns: 5,
      seed: 7,
      minutes: 45,
      ratio: 1,
      pace: false,
    })
  })

  it('takes each option', () => {
    const line =
      '--browser chromium --client new --view both --format gen5ou --turns 3 --seed 9 --frames f --minutes 20 --ratio 2 --pace'
    expect(roomOptions(line.split(' '))).toEqual({
      browser: 'chromium',
      client: 'new',
      view: 'both',
      format: 'gen5ou',
      turns: 3,
      seed: 9,
      frames: 'f',
      minutes: 20,
      ratio: 2,
      pace: true,
      held: false,
      whole: false,
      low: false,
      large: false,
      scenery: false,
    })
  })

  // Scene: the plan's runs with the sceneries (#273), a single in each view and a double.
  it('takes the run with the sceneries, which plays its own scenes', () => {
    expect(roomOptions(['--scenery', '--client', 'new'])).toMatchObject({
      scenery: true,
      view: 'top',
      format: 'gen5ou',
    })
    expect(roomOptions(['--scenery', '--view', 'both']).view).toBe('both')
    expect(roomOptions(['--scenery', '--format', 'gen5doublesou']).scenery).toBe(true)
    const others = ['--turns 3', '--pace', '--reload 2', '--held', '--whole', '--low', '--large']
    for (const other of others) {
      const name = other.split(' ')[0] ?? ''
      expect(() => roomOptions(['--scenery', ...other.split(' ')])).toThrow(
        `--scenery plays its own picks, without ${name}`,
      )
    }
    expect(() => roomOptions(['--scenery', '--format', 'gen5randombattle'])).toThrow(
      '--scenery plays gen5ou or gen5doublesou',
    )
  })

  // Scene: the plan's runs of a Random Battle, one played to its end and one with a reload (#269).
  it('takes a whole Random Battle, and a reload in one', () => {
    expect(roomOptions(['--format', 'gen5randombattle', '--whole'])).toMatchObject({
      format: 'gen5randombattle',
      whole: true,
      view: 'top',
    })
    expect(
      roomOptions(['--format', 'gen5randombattle', '--client', 'new', '--reload', '4']).reload,
    ).toBe(4)
  })

  // Scene: the plan's runs in a low window (#270): the new client's buttons and the old one's.
  it('takes the run in a low window, which plays its own scenes', () => {
    expect(roomOptions(['--low', '--client', 'new', '--browser', 'chromium'])).toMatchObject({
      low: true,
      view: 'top',
      format: 'gen5ou',
    })
    expect(roomOptions([]).low).toBe(false)
    const of = (args: string) => () => roomOptions(args.split(' '))
    for (const other of ['--view both', '--turns 3', '--pace', '--reload 2', '--held', '--whole']) {
      const name = other.split(' ')[0] ?? ''
      expect(of(`--low ${other}`)).toThrow(`--low plays its own picks, without ${name}`)
    }
    expect(of('--low --format gen5doublesou')).toThrow('--low plays gen5ou alone')
  })

  // Scene: the plan's runs of the larger frame at two pixel ratios (#268).
  it('takes the run of the larger frame at its two pixel ratios', () => {
    const large = ['--large', '--browser', 'chromium', '--client', 'new']
    expect(roomOptions(large)).toMatchObject({ large: true, ratio: 1 })
    expect(roomOptions([...large, '--ratio', '1.25'])).toMatchObject({ large: true, ratio: 1.25 })
    expect(() => roomOptions([...large, '--ratio', '2'])).toThrow('--large takes --ratio 1 or 1.25')
    expect(() => roomOptions(['--large'])).toThrow('--large needs --browser chromium')
    for (const other of ['--view top', '--turns 3', '--pace', '--reload 2', '--held', '--low']) {
      const name = other.split(' ')[0] ?? ''
      expect(() => roomOptions([...large, ...other.split(' ')])).toThrow(
        `--large plays no turn of its own, without ${name}`,
      )
    }
    expect(() => roomOptions([...large, '--format', 'gen5doublesou'])).toThrow(
      '--large plays gen5ou alone',
    )
    expect(roomOptions([]).large).toBe(false)
  })

  // Scene: the plan's runs with a reload of Showdown's tab (#260).
  it('takes the turn of a reload', () => {
    expect(roomOptions(['--reload', '4']).reload).toBe(4)
    expect(roomOptions(['--format', 'gen5doublesou', '--reload', '3']).reload).toBe(3)
    expect(roomOptions([]).reload).toBeUndefined()
  })

  // Scene: the plan's third run, a double in the top screen with two turns by Showdown's buttons.
  it('plays two turns of a double by default', () => {
    expect(roomOptions(['--format', 'gen5doublesou'])).toMatchObject({
      view: 'top',
      format: 'gen5doublesou',
      turns: 2,
    })
    expect(roomOptions(['--format', 'gen5doublesou', '--turns', '3']).turns).toBe(3)
  })

  it.each([
    [['--browser', 'opera'], '--browser takes firefox or chromium, not "opera"'],
    [['--client', 'stand-in'], "--client takes old or new: the room is Showdown's own"],
    [['--turns', '0'], '--turns takes a whole number from 1, not "0"'],
    [['--minutes', 'x'], '--minutes takes a whole number from 1, not "x"'],
    [['--ratio', '2'], '--ratio needs --browser chromium'],
    [['--view', 'side'], '--view takes top or both, not "side"'],
    [
      ['--format', 'gen9ou'],
      '--format takes gen5ou or gen5doublesou or gen5randombattle, not "gen9ou"',
    ],
    [['--format', 'gen5randombattle'], 'gen5randombattle takes --whole or --reload'],
    [['--whole'], '--whole plays gen5randombattle alone'],
    [
      ['--whole', '--format', 'gen5randombattle', '--turns', '3'],
      '--whole plays its own picks, without --turns',
    ],
    [
      ['--whole', '--format', 'gen5randombattle', '--reload', '4'],
      '--whole plays its own picks, without --reload',
    ],
    [['--view', 'both', '--format', 'gen5doublesou'], '--view both plays a single alone'],
    [['--reload', '1'], '--reload takes a turn from 2, not "1"'],
    [['--reload', 'x'], '--reload takes a whole number from 1, not "x"'],
    [['--reload', '4', '--view', 'both'], '--reload plays its own picks, without --view'],
    [['--reload', '4', '--turns', '3'], '--reload plays its own picks, without --turns'],
    [['--reload', '4', '--pace'], '--reload plays its own picks, without --pace'],
  ])('refuses %j', (args, message) => {
    expect(() => roomOptions(args)).toThrow(message)
  })
})
