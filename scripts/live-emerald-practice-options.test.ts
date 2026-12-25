import { describe, expect, it } from 'vitest'

import { DEFAULT_SEED, runOptions } from './live-emerald-practice-options.ts'

describe('the options of the run through the add-on (#194)', () => {
  it('plays a whole battle with the old client by default', () => {
    expect(runOptions(['--frames', 'out'])).toEqual({
      frames: 'out',
      seed: DEFAULT_SEED,
      minutes: 70,
      client: 'old',
      turns: undefined,
    })
  })

  it('takes a seed, the minutes, the new client and a limit of turns', () => {
    const args = '--frames out --seed 3 --minutes 10 --client new --turns 4'.split(' ')
    expect(runOptions(args)).toMatchObject({ seed: 3, minutes: 10, client: 'new', turns: 4 })
  })

  it('asks for the folder, and refuses a count that is none and the stand-in', () => {
    expect(() => runOptions([])).toThrow('--frames')
    expect(() => runOptions(['--frames', 'out', '--turns', '0'])).toThrow('--turns')
    expect(() => runOptions(['--frames', 'out', '--minutes', 'x'])).toThrow('--minutes')
    expect(() => runOptions(['--frames', 'out', '--client', 'stand-in'])).toThrow('--client')
  })
})

// Scene: the same command plays the game in Showdown's battle room (#248).
describe('the options of the run in the battle room (#248)', () => {
  it('leave the run as it is without --room', () => {
    expect(runOptions(['--frames', 'out']).room).toBeUndefined()
  })

  it('take the browser and https, and play in Chromium over http by default', () => {
    expect(runOptions(['--frames', 'out', '--room']).room).toEqual({
      browser: 'chromium',
      https: false,
    })
    const args = '--frames out --room --browser firefox --https --client new'.split(' ')
    expect(runOptions(args)).toMatchObject({
      client: 'new',
      room: { browser: 'firefox', https: true },
    })
  })

  it('refuse another browser, the room’s options without --room and a limit of turns with it', () => {
    const of = (args: string) => () => runOptions(args.split(' '))
    expect(of('--frames out --room --browser webkit')).toThrow('--browser')
    expect(of('--frames out --browser firefox')).toThrow('--room')
    expect(of('--frames out --https')).toThrow('--room')
    expect(of('--frames out --room --turns 2')).toThrow('--turns')
  })
})
