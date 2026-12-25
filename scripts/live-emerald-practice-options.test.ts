import { describe, expect, it } from 'vitest'

import { DEFAULT_SEED, runFormat, runOptions } from './live-emerald-practice-options.ts'

describe('the options of the run through the add-on (#194)', () => {
  it('plays a whole battle with the old client by default', () => {
    expect(runOptions(['--frames', 'out'])).toEqual({
      frames: 'out',
      seed: DEFAULT_SEED,
      minutes: 70,
      client: 'old',
      turns: undefined,
      format: 'gen9ou',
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

// Scene: the same command plays a double (#251).
describe('the format of the run through the add-on (#251)', () => {
  const format = (args: string) => runOptions(args.split(' ')).format

  it('is Gen 9 OU, Doubles OU or VGC 2025 Reg I, and no other', () => {
    expect(format('--frames out --format gen9doublesou')).toBe('gen9doublesou')
    expect(format('--frames out --format gen9vgc2025regi')).toBe('gen9vgc2025regi')
    expect(() => format('--frames out --format gen9ubers')).toThrow('--format')
  })

  it('keeps VGC to the page in its own tab', () => {
    expect(format('--frames out --room --format gen9doublesou')).toBe('gen9doublesou')
    expect(() => format('--frames out --room --format gen9vgc2025regi')).toThrow('--format')
  })

  it('leads as the format asks, and leaves the first member of VGC at home', () => {
    expect(runFormat('gen9ou')).toEqual({ doubles: false, leads: [0] })
    expect(runFormat('gen9doublesou')).toEqual({ doubles: true, leads: [0, 1] })
    expect(runFormat('gen9vgc2025regi')).toEqual({ doubles: true, leads: [5, 1, 2, 3] })
  })
})
