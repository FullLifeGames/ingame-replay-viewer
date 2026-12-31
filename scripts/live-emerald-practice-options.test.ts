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

  // Scene: the pick stands on Showdown as the player reloads the tab (#270).
  it('take a pick on Showdown before the reload', () => {
    const picked = (args: string) => runOptions(args.split(' ')).room?.picked
    expect(picked('--frames out --room --reload 3 --picked')).toBe(true)
    expect(picked('--frames out --room --reload 3')).toBeUndefined()
    const of = (args: string) => () => runOptions(args.split(' '))
    expect(of('--frames out --room --picked')).toThrow('--picked needs --reload')
    expect(of('--frames out --picked')).toThrow('--picked need --room')
  })

  // Scene: the player reloads Showdown's tab in turn 4 (#260).
  it('take the turn of a reload', () => {
    const reload = (args: string) => runOptions(args.split(' ')).room?.reload
    expect(reload('--frames out --room --reload 4')).toBe(4)
    expect(reload('--frames out --room --format gen8randombattle --reload 2')).toBe(2)
    expect(reload('--frames out --room')).toBeUndefined()
    const of = (args: string) => () => runOptions(args.split(' '))
    expect(of('--frames out --reload 4')).toThrow('--reload need --room')
    expect(of('--frames out --room --reload 1')).toThrow('--reload takes a turn from 2, not "1"')
    expect(of('--frames out --room --reload x')).toThrow('--reload takes a whole number')
    expect(of('--frames out --room --whole --reload 4')).toThrow('without --whole')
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
    const plain = { tera: true, gimmicks: [] }
    expect(runFormat('gen9ou')).toEqual({ ...plain, doubles: false, leads: [0] })
    expect(runFormat('gen9doublesou')).toEqual({ ...plain, doubles: true, leads: [0, 1] })
    expect(runFormat('gen9vgc2025regi')).toEqual({ ...plain, doubles: true, leads: [5, 1, 2, 3] })
  })
})

// Scene: the run picks a Mega Evolution or a Z-Move in the game (#252).
describe('the formats with a Mega Evolution or a Z-Move (#252)', () => {
  const FORMATS = [
    'gen9championsvgc2026regmd',
    'gen9nationaldex',
    'gen9nationaldexdoubles',
  ] as const

  it('run in the page’s own tab and in the battle room', () => {
    for (const format of FORMATS) {
      for (const more of ['', ' --room']) {
        const args = `--frames out${more} --format ${format}`.split(' ')
        expect(runOptions(args).format).toBe(format)
      }
    }
  })

  it('bring the holder first, with the gimmicks the run can switch on', () => {
    expect(FORMATS.map((format) => runFormat(format))).toEqual([
      { doubles: true, leads: [0, 2, 3, 4], tera: false, gimmicks: ['mega'] },
      // National Dex has Terastal Clause in singles alone.
      { doubles: false, leads: [1], tera: false, gimmicks: ['mega', 'zmove'] },
      { doubles: true, leads: [1, 0], tera: true, gimmicks: ['mega', 'zmove'] },
    ])
  })
})

// Scene: the same command plays a Random Battle, which has no Team Preview (#258).
describe('the random formats of the run through the add-on (#258)', () => {
  const FORMATS = ['gen9randombattle', 'gen9randomdoublesbattle'] as const

  it('run in the page’s own tab and in the battle room', () => {
    for (const format of FORMATS) {
      for (const more of ['', ' --room']) {
        const args = `--frames out${more} --format ${format}`.split(' ')
        expect(runOptions(args).format).toBe(format)
      }
    }
  })

  it('pick no lead, and offer Terastallization', () => {
    expect(FORMATS.map((format) => runFormat(format))).toEqual([
      { doubles: false, leads: [], tera: true, gimmicks: [] },
      { doubles: true, leads: [], tera: true, gimmicks: [] },
    ])
  })

  // Scene: Gen 8 has Dynamax and no Terastallization, though no clause of its rules says so (#259).
  it('play Gen 8’s Random Battle with a Dynamax and no Terastallization', () => {
    for (const more of ['', ' --room', ' --room --whole']) {
      const args = `--frames out${more} --format gen8randombattle`.split(' ')
      expect(runOptions(args).format).toBe('gen8randombattle')
    }
    expect(runFormat('gen8randombattle')).toEqual({
      doubles: false,
      leads: [],
      tera: false,
      gimmicks: ['max'],
    })
  })
})

// Scene: the practice battle's random formats hold Black 2's too, which Emerald's run cannot play.
describe('Black 2’s random format and the run of Emerald (#269)', () => {
  it('stays out of every way of the run', () => {
    for (const more of ['', ' --room', ' --room --whole']) {
      const args = `--frames out${more} --format gen5randombattle`.split(' ')
      expect(() => runOptions(args)).toThrow(/--format takes .*, not "gen5randombattle"/)
    }
  })
})
