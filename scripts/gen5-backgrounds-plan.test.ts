import { describe, expect, it } from 'vitest'

import { BACKGROUNDS } from '../src/gen5/background.ts'
import { mark, type MacroStep, wait } from '../src/gen5/macro.ts'
import {
  atPark,
  backgroundRun,
  frameLabel,
  readBackgroundsOptions,
} from './gen5-backgrounds-plan.ts'
import { LEAST_CHANGES } from './gen5-scenery-plan.ts'
import { POSE_TURNS } from './gen5-scenery-turns.ts'

const STEPS: MacroStep[] = [
  wait(5),
  mark('takeover'),
  wait(7),
  mark('park'),
  wait(9),
  mark('battle'),
]

// Scene: one session shows the set in Black 2 (#161), or the few backgrounds a change touched.
describe('readBackgroundsOptions', () => {
  it('plays every background of the set on a test replay', () => {
    expect(readBackgroundsOptions([], 1000)).toEqual({
      team: { from: 'replay', id: 'gen5ou-2718717830', turns: undefined },
      backgrounds: [...BACKGROUNDS],
      deadlineMs: 1000 + 90 * 60_000,
      disc: 'shown',
      change: false,
    })
  })

  it('plays the backgrounds it is given, in their order, on the replay it is given', () => {
    const named = ['--background', 'tournament_final', '--background', 'brush']
    const args = ['--replay', 'gen4ou-2719079523', '--minutes', '10', ...named]
    expect(readBackgroundsOptions(args, 0)).toEqual({
      team: { from: 'replay', id: 'gen4ou-2719079523', turns: undefined },
      backgrounds: ['tournament_final', 'brush'],
      deadlineMs: 10 * 60_000,
      disc: 'shown',
      change: false,
    })
  })

  // Scene: the film sets once with the pale disc and once without it (#182).
  it('hides the disc in the film sets with --hide-disc', () => {
    const args = ['--hide-disc', '--background', 'studio_11_1']
    expect(readBackgroundsOptions(args, 0)).toMatchObject({
      backgrounds: ['studio_11_1'],
      disc: 'hidden',
    })
  })

  // Scene: one battle whose scenery changes from one background to the next (#273).
  it('changes the scenery of one battle with --change', () => {
    expect(readBackgroundsOptions(['--change'], 0)).toMatchObject({
      backgrounds: [...BACKGROUNDS],
      change: true,
    })
  })

  // Scene: the pictures of the places (#273): all 32 first looks in a pose, or a battle with rain, a
  // Substitute and a Pokémon in the air, posed after each turn.
  it('poses for the pictures with --change --pose', () => {
    expect(readBackgroundsOptions(['--change', '--pose', 'places'], 0)).toMatchObject({
      change: true,
      pose: 'places',
      team: { turns: undefined },
    })
    expect(readBackgroundsOptions(['--change', '--pose', 'turns'], 0)).toMatchObject({
      pose: 'turns',
      team: { turns: undefined },
    })
    expect(readBackgroundsOptions(['--change', '--pose', 'hand'], 0)).toMatchObject({
      pose: 'hand',
      team: { id: 'gen5ou-2718717830', turns: POSE_TURNS },
    })
  })

  it('refuses a pose of another name, and one without --change', () => {
    expect(() => readBackgroundsOptions(['--change', '--pose', 'kite'], 0)).toThrow(
      '--pose takes places, turns or hand, not "kite"',
    )
    expect(() => readBackgroundsOptions(['--pose', 'places'], 0)).toThrow('--pose needs --change')
  })

  it('refuses --change with too few backgrounds for its scenes', () => {
    const few = BACKGROUNDS.slice(0, LEAST_CHANGES - 1).flatMap((name) => ['--background', name])
    expect(() => readBackgroundsOptions(['--change', ...few], 0)).toThrow(
      '--change needs 7 backgrounds or more',
    )
  })

  it('refuses a name outside the set', () => {
    expect(() => readBackgroundsOptions(['--background', 'kite_hill'], 0)).toThrow(
      'not "kite_hill"',
    )
  })
})

// Scene: the game boots once, and every battle starts from the state at the park, where the
// routine waits for the background.
describe('the runs of the backgrounds', () => {
  it('boots to the park and keeps the state there', () => {
    const boot = { steps: STEPS, startFrame: 0, watch: [], stateMarks: [] }
    expect(atPark(boot)).toEqual({ ...boot, steps: STEPS.slice(0, 4), stateMarks: ['park'] })
  })

  it("plays a background's battle from the park's state, at its frame", () => {
    const boot = { steps: STEPS, startFrame: 0, watch: [], stateMarks: [] }
    const park = { state: 'AQ==', stateSha: 'abc', startFrame: 267 }
    expect(backgroundRun(boot, park)).toEqual({ ...boot, ...park, steps: STEPS.slice(4) })
  })

  it('refuses a plan with no mark park', () => {
    const boot = { steps: [wait(5)], startFrame: 0, watch: [] }
    expect(() => atPark(boot)).toThrow(new Error('the entry has no mark park'))
  })

  it('names the frames of a run after its background', () => {
    expect(frameLabel('route_19_winter')).toBe('background-route_19_winter')
  })
})
