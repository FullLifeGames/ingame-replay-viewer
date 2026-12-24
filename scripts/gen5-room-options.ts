// The options of the run with the real game in Showdown's battle room (#247,
// scripts/gen5-room-run.ts): the browser, Showdown's client, the menus the player picks at, the seed,
// the frames' folder, the minutes, the screen's pixel ratio, and the pace comparison in place of the
// battle's scenes.
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { parseClient, type RealClient } from './gen5-live-practice-driver.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { ROOM_SCENES } from './gen5-room-plan.ts'

const BROWSERS = ['firefox', 'chromium'] as const
export type RoomBrowser = (typeof BROWSERS)[number]

export interface RoomOptions {
  readonly browser: RoomBrowser
  readonly client: RealClient
  /** The menus of a turn at which the player picks before the battle's end. */
  readonly turns: number
  readonly seed: number
  readonly frames: string
  readonly minutes: number
  /** Device pixels per CSS pixel; Chromium alone takes another than 1. */
  readonly ratio: number
  /** Compare the game's pace in a tab and in the frame; play no scene. */
  readonly pace: boolean
}

const fault = (text: string) => new RangeError(`gen5-room-run: ${text}`)

/** `option`'s value as a whole number from 1. */
function whole(option: string, value: string): number {
  if (!/^[1-9]\d*$/.test(value))
    throw fault(`${option} takes a whole number from 1, not "${value}"`)
  return Number(value)
}

function browserOf(value: string): RoomBrowser {
  const known = BROWSERS.find((each) => each === value)
  if (known === undefined) throw fault(`--browser takes firefox or chromium, not "${value}"`)
  return known
}

function clientOf(value: string): RealClient {
  const client = parseClient(value)
  if (client === 'stand-in') throw fault("--client takes old or new: the room is Showdown's own")
  return client
}

/** The run's options from its command line `args`. */
export function roomOptions(args: readonly string[]): RoomOptions {
  const { values } = parseArgs({
    args: [...args],
    options: {
      browser: { type: 'string', default: 'firefox' },
      client: { type: 'string', default: 'old' },
      turns: { type: 'string', default: String(ROOM_SCENES.length) },
      seed: { type: 'string', default: '7' },
      frames: { type: 'string', default: join(GEN5_PATHS.frames, 'room') },
      minutes: { type: 'string', default: '45' },
      ratio: { type: 'string', default: '1' },
      pace: { type: 'boolean', default: false },
    },
  })
  const browser = browserOf(values.browser)
  const ratio = whole('--ratio', values.ratio)
  if (ratio !== 1 && browser !== 'chromium') throw fault('--ratio needs --browser chromium')
  return {
    browser,
    client: clientOf(values.client),
    turns: whole('--turns', values.turns),
    seed: whole('--seed', values.seed),
    frames: values.frames,
    minutes: whole('--minutes', values.minutes),
    ratio,
    pace: values.pace,
  }
}
