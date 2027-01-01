// The options of the run with the real game in Showdown's battle room (#247,
// scripts/gen5-room-run.ts): the browser, Showdown's client, the view the battle is played in
// (#257), the format, the menus the player picks at, the seed, the frames' folder, the minutes, the
// screen's pixel ratio, and in place of the battle's scenes the pace comparison, a reload of
// Showdown's tab (#260), a stand at a knock-out (#267) or a whole Random Battle (#269).
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { parseClient, type RealClient } from './gen5-live-practice-driver.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { ROOM_SCENES } from './gen5-room-plan.ts'
import { DOUBLES_FORMAT, PRACTICE_FORMAT } from '../src/web/practice/live-names.ts'
import { ROOM_BROWSERS, type RoomBrowser } from './live-room-browser.ts'

/** The top screen over Showdown's scene, where the player picks on Showdown's buttons, or both
 * screens, where the player picks in the game. */
const VIEWS = ['top', 'both'] as const
/** Gen 5's Random Battle, which has no Team Preview (#269). */
export const RANDOM_FORMAT = 'gen5randombattle'
const FORMATS = [PRACTICE_FORMAT, DOUBLES_FORMAT, RANDOM_FORMAT] as const
/** The turns of a double: two picks of both places. */
const DOUBLE_TURNS = 2

export interface RoomOptions {
  readonly browser: RoomBrowser
  readonly client: RealClient
  readonly view: (typeof VIEWS)[number]
  readonly format: (typeof FORMATS)[number]
  /** The menus of a turn at which the player picks before the battle's end. */
  readonly turns: number
  readonly seed: number
  readonly frames: string
  readonly minutes: number
  /** Device pixels per CSS pixel; Chromium alone takes another than 1. */
  readonly ratio: number
  /** Compare the game's pace in a tab and in the frame; play no scene. */
  readonly pace: boolean
  /** The turn at whose menu the player reloads Showdown's tab, in place of the battle's scenes. */
  readonly reload?: number | undefined
  /** Stand at a knock-out that Blue's team at level 1 cannot avoid, in place of the battle's
   * scenes (#267). */
  readonly held: boolean
  /** One whole Random Battle, to its winner (#269). */
  readonly whole: boolean
  /** The scenes in a low window of Showdown's (#270, gen5-room-low.ts). */
  readonly low: boolean
  /** The larger frame at the first menu, and no turn (#268, gen5-room-large.ts). */
  readonly large: boolean
  /** The sceneries and the picture walk at the menus of a battle (#273, gen5-room-scenery.ts). */
  readonly scenery: boolean
}

const fault = (text: string) => new RangeError(`gen5-room-run: ${text}`)

/** `option`'s value as a whole number from 1. */
function whole(option: string, value: string): number {
  if (!/^[1-9]\d*$/.test(value))
    throw fault(`${option} takes a whole number from 1, not "${value}"`)
  return Number(value)
}

function browserOf(value: string): RoomBrowser {
  const known = ROOM_BROWSERS.find((each) => each === value)
  if (known === undefined) throw fault(`--browser takes firefox or chromium, not "${value}"`)
  return known
}

function clientOf(value: string): RealClient {
  const client = parseClient(value)
  if (client === 'stand-in') throw fault("--client takes old or new: the room is Showdown's own")
  return client
}

/** `value` as one of `known`, or a fault that names them. */
function oneOf<Value extends string>(
  option: string,
  value: string,
  known: readonly Value[],
): Value {
  const found = known.find((each) => each === value)
  if (found === undefined) throw fault(`${option} takes ${known.join(' or ')}, not "${value}"`)
  return found
}

/** The view and the format, which fix the menus the run plays by default. */
function battleOf(view: string, format: string, turns: string | undefined) {
  const made = {
    view: oneOf('--view', view, VIEWS),
    format: oneOf('--format', format, FORMATS),
  }
  const doubles = made.format === DOUBLES_FORMAT
  if (doubles && made.view === 'both') throw fault('--view both plays a single alone')
  const standard = doubles ? DOUBLE_TURNS : ROOM_SCENES.length
  return { ...made, turns: turns === undefined ? standard : whole('--turns', turns) }
}

/** The turn of `--reload`, whose button after turn 1 is that of a tab that came late. It plays both
 * views and its own picks, so the options of the other scenes make no sense with it. */
function reloadOf(value: string | undefined, args: readonly string[]): number | undefined {
  if (value === undefined) return undefined
  const turn = whole('--reload', value)
  if (turn < 2) throw fault(`--reload takes a turn from 2, not "${value}"`)
  const other = ['--view', '--turns', '--pace'].find((name) => args.includes(name))
  if (other !== undefined) throw fault(`--reload plays its own picks, without ${other}`)
  return turn
}

/** Whether `--held` was given. It picks once and plays a single in the top screen. */
function heldOf(held: boolean, format: string, args: readonly string[]): boolean {
  if (!held) return false
  const other = ['--view', '--turns', '--pace', '--reload'].find((name) => args.includes(name))
  if (other !== undefined) throw fault(`--held plays its own pick, without ${other}`)
  if (format === DOUBLES_FORMAT) throw fault(`--held plays ${PRACTICE_FORMAT} alone`)
  return true
}

/** Whether `--whole` was given. It and `--reload` alone play a Random Battle, whose start the other
 * scenes do not know, and `--whole` picks its own picks in the game. */
function wholeOf(isWhole: boolean, format: string, args: readonly string[]): boolean {
  if (!isWhole) {
    if (format === RANDOM_FORMAT && !args.includes('--reload')) {
      throw fault(`${RANDOM_FORMAT} takes --whole or --reload`)
    }
    return false
  }
  if (format !== RANDOM_FORMAT) throw fault(`--whole plays ${RANDOM_FORMAT} alone`)
  const other = ['--view', '--turns', '--pace', '--reload', '--held'].find((n) => args.includes(n))
  if (other !== undefined) throw fault(`--whole plays its own picks, without ${other}`)
  return true
}

/** Whether `--low` was given. It plays a single's own scenes, by the client. */
function lowOf(low: boolean, format: string, args: readonly string[]): boolean {
  if (!low) return false
  const names = ['--view', '--turns', '--pace', '--reload', '--held', '--whole']
  const other = names.find((name) => args.includes(name))
  if (other !== undefined) throw fault(`--low plays its own picks, without ${other}`)
  if (format !== PRACTICE_FORMAT) throw fault(`--low plays ${PRACTICE_FORMAT} alone`)
  return true
}

/** The pixel ratios of `--large`, which knows the window of each. */
const LARGE_RATIOS: readonly number[] = [1, 1.25]

/** Whether `--large` was given. It plays no turn, at a ratio whose window it knows. */
function largeOf(
  large: boolean,
  { format, browser, ratio }: Pick<RoomOptions, 'format' | 'browser' | 'ratio'>,
  args: readonly string[],
): boolean {
  if (!large) return false
  const names = ['--view', '--turns', '--pace', '--reload', '--held', '--whole', '--low']
  const other = names.find((name) => args.includes(name))
  if (other !== undefined) throw fault(`--large plays no turn of its own, without ${other}`)
  if (format !== PRACTICE_FORMAT) throw fault(`--large plays ${PRACTICE_FORMAT} alone`)
  if (browser !== 'chromium') throw fault('--large needs --browser chromium')
  if (!LARGE_RATIOS.includes(ratio)) throw fault('--large takes --ratio 1 or 1.25')
  return true
}

/** Whether `--scenery` was given. It plays its own teams in a single, and a double's sample teams. */
function sceneryOf(scenery: boolean, format: string, args: readonly string[]): boolean {
  if (!scenery) return false
  const names = ['--turns', '--pace', '--reload', '--held', '--whole', '--low', '--large']
  const other = names.find((name) => args.includes(name))
  if (other !== undefined) throw fault(`--scenery plays its own picks, without ${other}`)
  if (format === RANDOM_FORMAT)
    throw fault(`--scenery plays ${PRACTICE_FORMAT} or ${DOUBLES_FORMAT}`)
  return true
}

/** `value` as a pixel ratio, from 1. */
function ratioOf(value: string): number {
  if (!/^[1-9]\d*(\.\d+)?$/.test(value))
    throw fault(`--ratio takes a number from 1, not "${value}"`)
  return Number(value)
}

/** The run's options from its command line `args`. */
export function roomOptions(args: readonly string[]): RoomOptions {
  const { values } = parseArgs({
    args: [...args],
    options: {
      browser: { type: 'string', default: 'firefox' },
      client: { type: 'string', default: 'old' },
      view: { type: 'string', default: 'top' },
      format: { type: 'string', default: PRACTICE_FORMAT },
      turns: { type: 'string' },
      seed: { type: 'string', default: '7' },
      frames: { type: 'string', default: join(GEN5_PATHS.frames, 'room') },
      minutes: { type: 'string', default: '45' },
      ratio: { type: 'string', default: '1' },
      pace: { type: 'boolean', default: false },
      reload: { type: 'string' },
      held: { type: 'boolean', default: false },
      whole: { type: 'boolean', default: false },
      low: { type: 'boolean', default: false },
      large: { type: 'boolean', default: false },
      scenery: { type: 'boolean', default: false },
    },
  })
  const browser = browserOf(values.browser)
  const ratio = ratioOf(values.ratio)
  if (ratio !== 1 && browser !== 'chromium') throw fault('--ratio needs --browser chromium')
  const battle = battleOf(values.view, values.format, values.turns)
  return {
    browser,
    client: clientOf(values.client),
    ...battle,
    seed: whole('--seed', values.seed),
    frames: values.frames,
    minutes: whole('--minutes', values.minutes),
    ratio,
    pace: values.pace,
    // Before the others, so that a flag beside one of these is refused by its own words.
    scenery: sceneryOf(values.scenery, values.format, args),
    large: largeOf(values.large, { format: battle.format, browser, ratio }, args),
    low: lowOf(values.low, values.format, args),
    reload: reloadOf(values.reload, args),
    held: heldOf(values.held, values.format, args),
    whole: wholeOf(values.whole, values.format, args),
  }
}
