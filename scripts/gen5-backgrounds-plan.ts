// The pure part of scripts/gen5-backgrounds.ts (#161): its command line, and the direct entry's
// plan cut in two at the mark park. The first part boots the game once and keeps the state there;
// the second plays one battle from that state, so a background costs its battle's opening alone.
// With --change one battle walks through the backgrounds instead (gen5-scenery-plan.ts, #273).
// With --pose it takes the pictures of the places instead (gen5-scenery-pose.ts): `places` walks
// through each place's first look, `turns` poses after each of the replay's first turns, and `hand`
// after the hand turns of gen5-scenery-turns.ts.
// Usage: [--replay <id>] [--background <name>]... [--hide-disc] [--change
// [--pose places|turns|hand]] [--minutes <n>].
import { parseArgs } from 'node:util'

import { BACKGROUNDS } from '../src/gen5/background.ts'
import type { RunPlan } from '../src/gen5/hook.ts'
import { backgroundNamed, readReplayOptions, type ReplayOptions } from './gen5-replay-args.ts'
import { LEAST_CHANGES } from './gen5-scenery-plan.ts'
import { POSE_TURNS } from './gen5-scenery-turns.ts'

/** The test replay whose Pokémon stand on the backgrounds. */
const REPLAY = 'gen5ou-2718717830'

/** The mark the routine waits at for the page's writes (direct-takeover.ts). */
export const PARK = 'park'

/** The state at the park: its bytes in base64, main RAM's hash and the emulated frame. */
export type ParkState = Required<Pick<RunPlan, 'state' | 'startFrame'>> & Pick<RunPlan, 'stateSha'>

export interface BackgroundsOptions extends Pick<ReplayOptions, 'team' | 'deadlineMs' | 'disc'> {
  /** The backgrounds to play, in their order. */
  backgrounds: string[]
  /** Whether one battle changes its scenery from one background to the next. */
  change: boolean
  /** The poses of a battle's pictures, when asked for. */
  pose: PoseScene | undefined
}

/** The scenes of --pose. */
const POSE_SCENES = ['places', 'turns', 'hand'] as const
type PoseScene = (typeof POSE_SCENES)[number]

/** The scene that --pose names; it poses in the battle of --change alone. */
function poseOf(given: string | undefined, change: boolean): PoseScene | undefined {
  if (given === undefined) return undefined
  const scene = POSE_SCENES.find((name) => name === given)
  if (scene === undefined) throw new Error(`--pose takes places, turns or hand, not "${given}"`)
  if (!change) throw new Error('--pose needs --change')
  return scene
}

export function readBackgroundsOptions(args: string[], now: number): BackgroundsOptions {
  const { values } = parseArgs({
    args,
    options: {
      replay: { type: 'string', default: REPLAY },
      minutes: { type: 'string', default: '90' },
      background: { type: 'string', multiple: true, default: [...BACKGROUNDS] },
      'hide-disc': { type: 'boolean', default: false },
      change: { type: 'boolean', default: false },
      pose: { type: 'string' },
    },
  })
  const { replay, minutes, background, change } = values
  const run = readReplayOptions(['--replay', replay, '--minutes', minutes], now)
  const backgrounds = background.map(backgroundNamed)
  if (change && backgrounds.length < LEAST_CHANGES) {
    throw new Error(`--change needs ${String(LEAST_CHANGES)} backgrounds or more`)
  }
  const disc = values['hide-disc'] ? 'hidden' : 'shown'
  const pose = poseOf(values.pose, change)
  const team = pose === 'hand' ? { ...run.team, turns: POSE_TURNS } : run.team
  return { team, backgrounds, deadlineMs: run.deadlineMs, disc, change, pose }
}

/** The number of steps up to the mark park, the mark included. */
function stepsToPark({ steps }: RunPlan): number {
  const at = steps.findIndex((step) => step.kind === 'mark' && step.name === PARK)
  if (at < 0) throw new Error(`the entry has no mark ${PARK}`)
  return at + 1
}

/** The entry from boot to the park, which keeps its state. */
export function atPark(entry: RunPlan): RunPlan {
  return { ...entry, steps: entry.steps.slice(0, stepsToPark(entry)), stateMarks: [PARK] }
}

/** The entry from the park's state on: its writes and the battle's opening. */
export function backgroundRun(entry: RunPlan, park: ParkState): RunPlan {
  return { ...entry, ...park, steps: entry.steps.slice(stepsToPark(entry)) }
}

/** The label of a background's run, which names its frames. */
export const frameLabel = (background: string) => `background-${background}`
