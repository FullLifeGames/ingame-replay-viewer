// The command line of scripts/gen5-jump.ts (#223): the test replay, the turns to jump to in their
// order, the blocks to play after each arrival, the player who stands near and the deadline. The
// replay's id, the near side, the label and the deadline come from the moment script's rules
// (gen5-moment-args.ts).
// Usage: --replay <id>, --turns <n,…>, --play <n>, --near p1|p2, --minutes <n>, --settle <frames>.
import { parseArgs } from 'node:util'

import { type MomentTeam, readMomentOptions } from './gen5-moment-args.ts'

export interface JumpOptions {
  team: Extract<MomentTeam, { from: 'replay' }>
  /** The turns to jump to, in their order, each from the state at turn 1; 0 plays the opening
   * again from the state kept at the park. */
  turns: readonly number[]
  /** The blocks played after each arrival, and checked. */
  play: number
  /** The prefix of the run's frames. */
  label: string
  deadlineMs: number
  /** For the measurement: the frames each jump waits before its turn stands; a jump to turn 1 is
   * pictured meanwhile. */
  settle?: number
}

/** A whole number from `least`. */
function wholeOf(option: string, value: string, least = 1): number {
  const number = Number(value)
  if (value === '' || !Number.isInteger(number) || number < least) {
    throw new Error(`--${option} takes a whole number from ${String(least)}, not "${value}".`)
  }
  return number
}

export function readJumpOptions(args: string[], now: number): JumpOptions {
  const { values } = parseArgs({
    args,
    options: {
      replay: { type: 'string' },
      turns: { type: 'string' },
      play: { type: 'string', default: '2' },
      near: { type: 'string' },
      minutes: { type: 'string', default: '30' },
      settle: { type: 'string' },
    },
  })
  const { replay, turns, minutes } = values
  if (replay === undefined) {
    throw new Error('gen5-jump jumps in a test replay: give it --replay <id>.')
  }
  if (turns === undefined) throw new Error('gen5-jump jumps to turns: give it --turns <n,…>.')
  const side = values.near === undefined ? [] : ['--near', values.near]
  const moment = readMomentOptions(['--replay', replay, '--minutes', minutes, ...side], now)
  if (moment.team.from !== 'replay') throw new Error('the moment script dropped the replay')
  const settle = values.settle === undefined ? {} : { settle: wholeOf('settle', values.settle) }
  return {
    ...settle,
    team: moment.team,
    turns: turns.split(',').map((turn) => wholeOf('turns', turn, 0)),
    play: wholeOf('play', values.play),
    label: `${moment.label}-jump`,
    deadlineMs: moment.deadlineMs,
  }
}
