// The practice run's options (#178, #185, #196, #199): the frames' folder, the seed, the minutes,
// the Showdown tab's client, the battle's format, the battle room, the page's disc box, and what a
// short run for one fault takes: `--insecure`, `--team`, `--lead` and `--turns`. `--room`
// takes the room's number, so a run lands on a known background: the Gen 5 page picks it from the
// battle's format and the room's ID (src/gen5/background.ts).
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { toID } from '@pkmn/dex'

import { backgroundOf, type BackgroundName } from '../src/gen5/background.ts'
import {
  DOUBLES_FORMAT,
  FORMAT_LABELS,
  PRACTICE_FORMAT,
  type PRACTICE_FORMATS,
  PRACTICE_RANDOM_FORMATS,
} from '../src/web/practice/live-names.ts'
import { type ClientChoice, parseClient } from './gen5-live-practice-driver.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import type { PracticeTeam } from './live-teams.ts'

/** A battle room the run asks the server for: its number, its ID and the background it gives. */
export interface PracticeRoom {
  readonly n: number
  readonly id: string
  readonly background: BackgroundName
}

type PracticeFormat = (typeof PRACTICE_FORMATS)[number]

/** The background the Gen 5 page shows in the room `id`, a battle of `format`. */
export const roomBackground = (id: string, format: PracticeFormat): BackgroundName =>
  backgroundOf({ format: FORMAT_LABELS[format] }, id)

/** The room `value` names in `format`: a whole number from 1. Throws on any other. */
export function roomOf(value: string, format: PracticeFormat): PracticeRoom {
  const n = /^\d+$/.test(value) ? Number(value) : 0
  if (n < 1) {
    throw new RangeError(`gen5-live-practice: --room takes a whole number from 1, not "${value}"`)
  }
  const id = `battle-${format}-${String(n)}`
  return { n, id, background: roomBackground(id, format) }
}

/** Gen 5's Random Battle, for which Showdown draws the teams (#269). */
const RANDOM_FORMAT = 'gen5randombattle'

/** The formats Black 2's practice run plays: Gen 5 OU, its Doubles OU (#199) and its Random
 * Battle (#269). */
export const BLACK2_FORMATS = [PRACTICE_FORMAT, DOUBLES_FORMAT, RANDOM_FORMAT] as const
export type Black2Format = (typeof BLACK2_FORMATS)[number]

/** `--format`'s value; Gen 5 OU when none is given. Throws on any other. */
export function parseFormat(value: string | undefined): Black2Format {
  const format = value ?? PRACTICE_FORMAT
  const known = BLACK2_FORMATS.find((each) => each === format)
  if (known === undefined) {
    throw new RangeError(
      `gen5-live-practice: --format takes ${BLACK2_FORMATS.join(' or ')}, not "${format}"`,
    )
  }
  return known
}

/** `option`'s value as a whole number from 1. Throws on any other. */
function wholeOf(option: string, value: string): number {
  const n = /^\d+$/.test(value) ? Number(value) : 0
  if (n < 1) {
    throw new RangeError(
      `gen5-live-practice: ${option} takes a whole number from 1, not "${value}"`,
    )
  }
  return n
}

/** The player's side: the team's place in the stand-in's list, and the lead's place in the team;
 * no lead where the battle asks for none. */
export interface PracticeSide {
  readonly at: number
  readonly lead: number | readonly []
}

/** The random format's side: its entry stands behind the `teams` sample teams in the stand-in's
 * list, and it takes no team and no lead. */
function randomSide(teams: number, team: number, lead: string | undefined): PracticeSide {
  if (team !== 1 || lead !== undefined) {
    throw new RangeError(`gen5-live-practice: ${RANDOM_FORMAT} takes no --team and no --lead`)
  }
  return { at: teams + PRACTICE_RANDOM_FORMATS.indexOf(RANDOM_FORMAT), lead: [] }
}

/** The side `--team` and `--lead` name in `format`: the format's team number `team`, from 1, and
 * its member of the species `lead`, or its first. Throws with the names there are. */
export function sideOf(
  teams: readonly PracticeTeam[],
  format: Black2Format,
  team: number,
  lead: string | undefined,
): PracticeSide {
  if (format === RANDOM_FORMAT) return randomSide(teams.length, team, lead)
  const own = teams.filter((each) => each.format === format)
  const chosen = own[team - 1]
  if (chosen === undefined) {
    const there = own.map(({ name }, at) => `${String(at + 1)} is ${name}`).join('; ')
    throw new RangeError(
      `gen5-live-practice: --team takes 1 to ${String(own.length)} in ${format}, not ${String(team)}: ${there}`,
    )
  }
  const species = chosen.sets.map((set) => set.species)
  const at = lead === undefined ? 0 : species.findIndex((each) => toID(each) === toID(lead))
  if (at < 0) {
    throw new RangeError(
      `gen5-live-practice: --lead takes a species of the team, not "${lead ?? ''}": ${species.join(', ')}`,
    )
  }
  return { at: teams.indexOf(chosen), lead: at }
}

/** What the run starts with. */
export interface PracticeOptions {
  readonly frames: string
  readonly seed: number
  readonly minutes: number
  readonly client: ClientChoice
  /** The battle's format: Gen 5 OU, or Gen 5 Doubles OU. */
  readonly format: Black2Format
  /** The battle room; the server's next one when none is given. */
  readonly room?: PracticeRoom
  /** Tick the Gen 5 page's box that hides the pale disc in a film set. */
  readonly hideDisc: boolean
  /** Serve the pages under a host name that is no secure context. */
  readonly insecure: boolean
  /** The player's sample team, by its number among the format's, from 1. */
  readonly team: number
  /** The species that leads; the team's first without one. */
  readonly lead?: string
  /** End once this many picks of the game stand in Showdown's battle; the whole battle without. */
  readonly turns?: number
}

/** The run's options from its command line `args`. */
export function practiceOptions(args: readonly string[]): PracticeOptions {
  const { values } = parseArgs({
    args: [...args],
    options: {
      frames: { type: 'string', default: join(GEN5_PATHS.frames, 'live-practice') },
      seed: { type: 'string', default: '7' },
      minutes: { type: 'string', default: '120' },
      client: { type: 'string', default: 'stand-in' },
      format: { type: 'string', default: PRACTICE_FORMAT },
      room: { type: 'string' },
      'hide-disc': { type: 'boolean', default: false },
      insecure: { type: 'boolean', default: false },
      team: { type: 'string', default: '1' },
      lead: { type: 'string' },
      turns: { type: 'string' },
    },
  })
  const base = {
    frames: values.frames,
    seed: Number(values.seed),
    minutes: Number(values.minutes),
    client: parseClient(values.client),
    format: parseFormat(values.format),
    hideDisc: values['hide-disc'],
    insecure: values.insecure,
    team: wholeOf('--team', values.team),
  }
  return {
    ...base,
    ...(values.room === undefined ? {} : { room: roomOf(values.room, base.format) }),
    ...(values.lead === undefined ? {} : { lead: values.lead }),
    ...(values.turns === undefined ? {} : { turns: wholeOf('--turns', values.turns) }),
  }
}
