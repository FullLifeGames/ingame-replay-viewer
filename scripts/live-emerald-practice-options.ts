// The options of the run through the add-on (scripts/live-emerald-practice.ts, #194): the folder for
// its frames, the seed of the near side's picks, the minutes, Showdown's client, and a limit of turns
// for a short run that shows the setup works. With --room the run plays in Showdown's battle room
// instead (live-emerald-room.ts, #248), in the browser of --browser and, with --https, behind the
// https proxy of the runs; with --whole it plays one battle there to its end
// (live-emerald-room-whole-turns.ts, #258), with --reload it reloads the Showdown tab at a turn's
// menu (live-emerald-room-reload.ts, #260), and with --held it stands at held knock-outs
// (live-emerald-room-held.ts, #265).
import { parseArgs } from 'node:util'

import { Dex } from '@pkmn/sim'

import { EMERALD_RANDOM_FORMATS } from '../src/web/practice/live-names.ts'
import { parseClient, type RealClient } from './gen5-live-practice-driver.ts'
import { ROOM_BROWSERS, type RoomBrowser } from './live-room-browser.ts'

/** The seed of the near side's picks and of the foe's: with it the foe lets the Choice Band's holder
 * last its first turn, so the locked move comes (the spec counts it). */
export const DEFAULT_SEED = 5
/** A whole battle takes 10 to 35 minutes at the game's own pace. */
const MINUTES = 70
/** A whole battle in the room, at 30 s a turn and up to 101 s in a double (#258). */
const WHOLE_MINUTES = 150

/** The formats of the sample teams that the run plays. */
const RUN_FORMATS = [
  'gen9ou',
  'gen9doublesou',
  'gen9vgc2025regi',
  'gen9championsvgc2026regmd',
  'gen9nationaldex',
  'gen9nationaldexdoubles',
  ...EMERALD_RANDOM_FORMATS,
] as const
export type RunFormat = (typeof RUN_FORMATS)[number]
/** The run in the battle room plays all of them but Gen 9 VGC, which Champions' VGC stands for. */
const ROOM_FORMATS: readonly RunFormat[] = RUN_FORMATS.filter((each) => each !== 'gen9vgc2025regi')
/** The whole battle in the room (#258): Gen 9 OU and the random formats, single and double. */
const WHOLE_FORMATS: readonly RunFormat[] = ['gen9ou', 'gen9doublesou', ...EMERALD_RANDOM_FORMATS]
/** A sample team's size. */
const TEAM = 6

/** The places of the team that Team Preview picks where the plain order would miss the run's
 * gimmick: Champions brings four of six with its Mega's holder first, and National Dex leads with
 * the holder of Groundium Z, beside the Mega's in a double. */
const LEADS: Partial<Record<RunFormat, readonly number[]>> = {
  gen9championsvgc2026regmd: [0, 2, 3, 4],
  gen9nationaldex: [1],
  gen9nationaldexdoubles: [1, 0],
}

export interface FormatNeeds {
  /** Whether two Pokémon stand on a side. */
  readonly doubles: boolean
  /** The places of the team that Team Preview picks, the leads first. */
  readonly leads: number[]
  /** Whether the format has Terastallization. */
  readonly tera: boolean
  /** The gimmicks beside it that the run's team can switch on. */
  readonly gimmicks: readonly ('mega' | 'zmove' | 'max')[]
}

const CHAMPIONS_VGC = 'gen9championsvgc2026regmd'

/** @pkmn/sim has no Champions rules: its VGC is a double without Terastallization or Z-Moves. */
const champions: FormatNeeds = {
  doubles: true,
  leads: [...(LEADS[CHAMPIONS_VGC] ?? [])],
  tera: false,
  gimmicks: ['mega'],
}

/** The gimmicks beside Tera of a format of generation `gen`: Gen 8 has Dynamax, and National Dex
 * brings back Mega Evolution and Z-Moves. */
function gimmicksOf(id: string, gen: number): FormatNeeds['gimmicks'] {
  if (gen === 8) return ['max']
  return id.includes('nationaldex') ? ['mega', 'zmove'] : []
}

/** What the run needs of a format. A format of Gen 9 that brings part of the team leaves the first
 * member at home, so that the game's party differs from the team. A random format has no Team
 * Preview, so nobody picks a lead. */
export function runFormat(format: RunFormat): FormatNeeds {
  if (format === CHAMPIONS_VGC) return champions
  const found = Dex.formats.get(format)
  const rules = Dex.formats.getRuleTable(found)
  const doubles = found.gameType === 'doubles'
  const picked = rules.pickedTeamSize
  const places = Array.from({ length: picked ?? (doubles ? 2 : 1) }, (_, at) => at)
  const { gen } = Dex.forFormat(found)
  const home = picked !== null ? places.map((at) => (at === 0 ? TEAM - 1 : at)) : places
  return {
    doubles,
    leads: rules.has('teampreview') ? [...(LEADS[format] ?? home)] : [],
    tera: gen === 9 && !rules.has('terastalclause'),
    gimmicks: gimmicksOf(found.id, gen),
  }
}

export interface RunOptions {
  readonly frames: string
  readonly seed: number
  readonly minutes: number
  readonly client: RealClient
  readonly format: RunFormat
  /** Stop at the first menu past this many turns; the whole battle without it. */
  readonly turns: number | undefined
  /** The run in the battle room; without it the run plays on Emerald's page in a tab. */
  readonly room?: RoomWay | undefined
}

export interface RoomWay {
  readonly browser: RoomBrowser
  /** Showdown's client and our page stand behind the https proxy. */
  readonly https: boolean
  /** Both sides pick at random until the battle has a winner. */
  readonly whole?: true
  /** The turn at whose menu the run reloads the player's Showdown tab (#260). */
  readonly reload?: number
  /** The player picks on Showdown before the reload, and Blue waits (#270). */
  readonly picked?: true
  /** The run stands at knock-outs of the foe that wait for its next Pokémon (#265). */
  readonly held?: true
}

const fault = (text: string) => new RangeError(`live-emerald-practice: ${text}`)

function countOf(name: string, value: string): number {
  if (/^[1-9]\d*$/.test(value)) return Number(value)
  throw fault(`--${name} takes a whole number from 1, not "${value}"`)
}

interface RoomValues {
  readonly room: boolean
  readonly browser?: string | undefined
  readonly https: boolean
  readonly whole: boolean
  readonly turns?: string | undefined
  readonly reload?: string | undefined
  readonly held: boolean
  readonly picked: boolean
  readonly format: string
}

/** The formats the run plays where it stands, with the words that say where. */
function formatsOf({ room, whole }: RoomValues): [readonly RunFormat[], string] {
  if (whole) return [WHOLE_FORMATS, ' with --whole']
  return room ? [ROOM_FORMATS, ' with --room'] : [RUN_FORMATS, '']
}

function formatOf(value: string, way: RoomValues): RunFormat {
  const [known, where] = formatsOf(way)
  const format = known.find((each) => each === value)
  if (format !== undefined) return format
  throw fault(`--format takes ${known.join(' or ')}${where}, not "${value}"`)
}

/** The turn of a reload, which a battle past turn 1 alone catches up with. */
function reloadTurn(value: string, whole: boolean): number {
  if (whole) throw fault('--reload plays its own picks, without --whole')
  const turn = countOf('reload', value)
  if (turn < 2) throw fault(`--reload takes a turn from 2, not "${value}"`)
  return turn
}

/** Refuses the options of the battle room in a run without it. */
function noRoom({ browser, https, whole, reload, held, picked }: RoomValues): void {
  if (browser !== undefined || https || whole || held || reload !== undefined)
    throw fault('--browser, --https, --whole, --held and --reload need --room')
  if (picked) throw fault('--picked need --room')
}

/** A pick on Showdown before the reload, which alone makes one. */
function pickedWay({ picked, reload }: RoomValues): Pick<RoomWay, 'picked'> {
  if (!picked) return {}
  if (reload === undefined) throw fault('--picked needs --reload')
  return { picked }
}

/** The run at held knock-outs plays Gen 9 OU against a team of its own, and picks by itself. */
function heldWay({ held, whole, reload, format }: RoomValues): Pick<RoomWay, 'held'> {
  if (!held) return {}
  if (whole || reload !== undefined) throw fault('--held plays without --whole and --reload')
  if (format !== 'gen9ou') throw fault(`--held plays gen9ou alone, not "${format}"`)
  return { held }
}

function roomWay(values: RoomValues): RoomWay | undefined {
  const { room, browser, https, whole, turns, reload } = values
  if (!room) {
    noRoom(values)
    return undefined
  }
  if (turns !== undefined) throw fault('--turns has no use with --room, whose turns are planned')
  const wanted = browser ?? 'chromium'
  const known = ROOM_BROWSERS.find((each) => each === wanted)
  if (known === undefined) throw fault(`--browser takes firefox or chromium, not "${wanted}"`)
  return {
    browser: known,
    https,
    ...(whole ? { whole } : {}),
    ...(reload === undefined ? {} : { reload: reloadTurn(reload, whole) }),
    ...heldWay(values),
    ...pickedWay(values),
  }
}

/** The run's options from its command line `args`. */
export function runOptions(args: readonly string[]): RunOptions {
  const { values } = parseArgs({
    args: [...args],
    options: {
      frames: { type: 'string' },
      seed: { type: 'string', default: String(DEFAULT_SEED) },
      minutes: { type: 'string' },
      client: { type: 'string', default: 'old' },
      format: { type: 'string', default: 'gen9ou' },
      turns: { type: 'string' },
      room: { type: 'boolean', default: false },
      browser: { type: 'string' },
      https: { type: 'boolean', default: false },
      whole: { type: 'boolean', default: false },
      reload: { type: 'string' },
      held: { type: 'boolean', default: false },
      picked: { type: 'boolean', default: false },
    },
  })
  const client = parseClient(values.client)
  if (client === 'stand-in') throw fault("--client takes old or new: the run plays Showdown's own")
  if (values.frames === undefined) throw fault('--frames names the folder for the pictures')
  return {
    frames: values.frames,
    seed: countOf('seed', values.seed),
    minutes: countOf('minutes', values.minutes ?? String(values.whole ? WHOLE_MINUTES : MINUTES)),
    client,
    format: formatOf(values.format, values),
    turns: values.turns === undefined ? undefined : countOf('turns', values.turns),
    room: roomWay(values),
  }
}
