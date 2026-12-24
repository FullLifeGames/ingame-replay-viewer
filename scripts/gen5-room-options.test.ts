import { describe, expect, it } from 'vitest'

import { roomOptions } from './gen5-room-options'

describe("the options of the run in Showdown's battle room (#247)", () => {
  it('plays every scene in Firefox with the old client by default', () => {
    expect(roomOptions([])).toMatchObject({
      browser: 'firefox',
      client: 'old',
      turns: 5,
      seed: 7,
      minutes: 45,
      ratio: 1,
      pace: false,
    })
  })

  it('takes each option', () => {
    const line =
      '--browser chromium --client new --turns 3 --seed 9 --frames f --minutes 20 --ratio 2 --pace'
    expect(roomOptions(line.split(' '))).toEqual({
      browser: 'chromium',
      client: 'new',
      turns: 3,
      seed: 9,
      frames: 'f',
      minutes: 20,
      ratio: 2,
      pace: true,
    })
  })

  it.each([
    [['--browser', 'opera'], '--browser takes firefox or chromium, not "opera"'],
    [['--client', 'stand-in'], "--client takes old or new: the room is Showdown's own"],
    [['--turns', '0'], '--turns takes a whole number from 1, not "0"'],
    [['--minutes', 'x'], '--minutes takes a whole number from 1, not "x"'],
    [['--ratio', '2'], '--ratio needs --browser chromium'],
  ])('refuses %j', (args, message) => {
    expect(() => roomOptions(args)).toThrow(message)
  })
})
