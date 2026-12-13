// The options of the run through the add-on (scripts/live-emerald-practice.ts, #194): the folder for
// its frames, the seed of the near side's picks, the minutes, Showdown's client, and a limit of turns
// for a short run that shows the setup works.
import { parseArgs } from 'node:util'

import { parseClient, type RealClient } from './gen5-live-practice-driver.ts'

/** The seed of the near side's picks and of the foe's: with it the foe lets the Choice Band's holder
 * last its first turn, so the locked move comes (the spec counts it). */
export const DEFAULT_SEED = 5
/** A whole battle takes 10 to 35 minutes at the game's own pace. */
const MINUTES = 70

export interface RunOptions {
  readonly frames: string
  readonly seed: number
  readonly minutes: number
  readonly client: RealClient
  /** Stop at the first menu past this many turns; the whole battle without it. */
  readonly turns: number | undefined
}

const fault = (text: string) => new RangeError(`live-emerald-practice: ${text}`)

function countOf(name: string, value: string): number {
  if (/^[1-9]\d*$/.test(value)) return Number(value)
  throw fault(`--${name} takes a whole number from 1, not "${value}"`)
}

/** The run's options from its command line `args`. */
export function runOptions(args: readonly string[]): RunOptions {
  const { values } = parseArgs({
    args: [...args],
    options: {
      frames: { type: 'string' },
      seed: { type: 'string', default: String(DEFAULT_SEED) },
      minutes: { type: 'string', default: String(MINUTES) },
      client: { type: 'string', default: 'old' },
      turns: { type: 'string' },
    },
  })
  const client = parseClient(values.client)
  if (client === 'stand-in') throw fault("--client takes old or new: the run plays Showdown's own")
  if (values.frames === undefined) throw fault('--frames names the folder for the pictures')
  return {
    frames: values.frames,
    seed: countOf('seed', values.seed),
    minutes: countOf('minutes', values.minutes),
    client,
    turns: values.turns === undefined ? undefined : countOf('turns', values.turns),
  }
}
