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
    })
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
    [['--format', 'gen9ou'], '--format takes gen5ou or gen5doublesou, not "gen9ou"'],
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
