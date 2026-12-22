import { describe, expect, it } from 'vitest'

import { BACKGROUNDS } from '../src/gen5/background.ts'
import { readMomentOptions } from './gen5-moment-args.ts'
import { backgroundLine, readReplayOptions } from './gen5-replay-args.ts'

const NOW = 1_000_000
const ID = 'gen5ou-2718717830'

// Scene: the integrator plays a test replay whole (#110): the first run, a second run against
// the first one's marks, and a smoke run of the first blocks.
describe('readReplayOptions', () => {
  it('plays the replay as run 1 for 90 minutes, a frame every 30 frames, every block', () => {
    expect(readReplayOptions(['--replay', ID], NOW)).toEqual({
      team: { from: 'replay', id: ID, turns: undefined },
      label: `nosave-direct-${ID}-replay-r1`,
      deadlineMs: NOW + 90 * 60_000,
      run: 1,
      every: 30,
      blocks: undefined,
      against: undefined,
      disc: 'shown',
    })
  })

  it('takes the run, the frames, the first blocks, the minutes and the marks to compare with', () => {
    const args = ['--replay', ID, '--run', '2', '--every', '10', '--blocks', '30']
    const against = `build/gen5/runs/nosave-direct-${ID}-replay-r1.json`
    expect(readReplayOptions([...args, '--minutes', '30', '--against', against], NOW)).toEqual({
      team: { from: 'replay', id: ID, turns: undefined },
      label: `nosave-direct-${ID}-replay-r2`,
      deadlineMs: NOW + 30 * 60_000,
      run: 2,
      every: 10,
      blocks: 30,
      against,
      disc: 'shown',
    })
  })

  // Scene: the integrator plays a replay from player 2's side (#220); the label keeps its marks
  // file apart from the run from player 1's.
  it('takes the side that stands near and marks the label for player 2', () => {
    const options = readReplayOptions(['--replay', ID, '--near', 'p2'], NOW)
    expect(options.team).toEqual({ from: 'replay', id: ID, turns: undefined, near: 'p2' })
    expect(options.label).toBe(`nosave-direct-${ID}-p2-replay-r1`)
  })

  it('keeps the label and the team of player 1 near with no --near or with --near p1', () => {
    const options = readReplayOptions(['--replay', ID, '--near', 'p1'], NOW)
    expect(options).toEqual(readReplayOptions(['--replay', ID], NOW))
  })

  it('refuses a side that is no player', () => {
    expect(() => readReplayOptions(['--replay', ID, '--near', 'p3'], NOW)).toThrow(
      new Error('--near takes p1 or p2, not "p3".'),
    )
  })

  // Scene: the side that stands near belongs to a replay's team; the moment script's hand team
  // has none.
  it('refuses --near with no replay, as the moment script reads it', () => {
    expect(() => readMomentOptions(['--near', 'p2'], NOW)).toThrow(
      new Error('--near is for --replay alone: the hand team stands near as it is.'),
    )
  })

  it('refuses a run with no replay', () => {
    expect(() => readReplayOptions([], NOW)).toThrow(
      new Error('gen5-replay plays a test replay: give it --replay <id>.'),
    )
  })

  it('refuses an id outside the rule of the moment script', () => {
    expect(() => readReplayOptions(['--replay', 'Gen5OU'], NOW)).toThrow(
      new Error(
        `--replay takes a test replay's id, lower-case letters and digits with single hyphens between them, not "Gen5OU".`,
      ),
    )
  })

  it('refuses minutes that are not positive', () => {
    expect(() => readReplayOptions(['--replay', ID, '--minutes', '0'], NOW)).toThrow(
      new Error('--minutes takes a positive number, not "0".'),
    )
  })

  it('refuses a run, frames or blocks that are not whole numbers from 1', () => {
    expect(() => readReplayOptions(['--replay', ID, '--run', '0'], NOW)).toThrow(
      new Error('--run takes a whole number from 1, not "0".'),
    )
    expect(() => readReplayOptions(['--replay', ID, '--every', '2.5'], NOW)).toThrow(
      new Error('--every takes a whole number from 1, not "2.5".'),
    )
    expect(() => readReplayOptions(['--replay', ID, '--blocks', 'all'], NOW)).toThrow(
      new Error('--blocks takes a whole number from 1, not "all".'),
    )
  })

  it('refuses an option it does not know', () => {
    expect(() => readReplayOptions(['--replay', ID, '--scene', 'hits'], NOW)).toThrow(
      "Unknown option '--scene'",
    )
  })
})

// Scene: no played test replay reaches route_19 or giant_chasm by the rule (#144, plan D7), so a
// run forces the background; a typo names the set, and the log says which background played.
describe('the forced background', () => {
  it.each(['giant_chasm', 'route_19_winter', 'tournament_final'])(
    'forces %s, a background of the set',
    (name) => {
      const options = readReplayOptions(['--replay', ID, '--background', name], NOW)
      expect(options.background).toBe(name)
    },
  )

  it('leaves the rule alone with no option', () => {
    expect(readReplayOptions(['--replay', ID], NOW).background).toBeUndefined()
  })

  it('refuses a background outside the set and lists the set', () => {
    expect(() => readReplayOptions(['--replay', ID, '--background', 'kite_hill'], NOW)).toThrow(
      new Error(
        `--background takes a background of the set (${BACKGROUNDS.join(', ')}), not "kite_hill".`,
      ),
    )
  })

  it('logs the background, and says when the option forced it', () => {
    expect(backgroundLine('desert_resort', false)).toBe('background: desert_resort')
    expect(backgroundLine('giant_chasm', true)).toBe(
      'background: giant_chasm (forced by --background)',
    )
  })
})

// Scene: a run shows the film sets with the pale disc hidden, as the page's option does (#182).
describe('the disc', () => {
  it('draws it as the game does unless --hide-disc asks for the hide', () => {
    expect(readReplayOptions(['--replay', ID], NOW).disc).toBe('shown')
    expect(readReplayOptions(['--replay', ID, '--hide-disc'], NOW).disc).toBe('hidden')
  })
})
