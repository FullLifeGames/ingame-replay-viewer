// The practice run's options (#178, #196): the frames' folder, the seed, the minutes, the Showdown
// tab's client, the battle room and the page's disc box. `--room` takes a number, or `film` for
// the first room from 1 whose ID gives a film set of Pokéstar Studios, so a run lands on a known
// background: the Gen 5 page picks it from the battle room's ID (src/gen5/background.ts).
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { backgroundOf, type BackgroundName, isFilmSet } from '../src/gen5/background.ts'
import { PRACTICE_FORMAT } from '../src/web/practice/live-names.ts'
import { type ClientChoice, parseClient } from './gen5-live-practice-driver.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** A battle room the run asks the server for: its number, its ID and the background it gives. */
export interface PracticeRoom {
  readonly n: number
  readonly id: string
  readonly background: BackgroundName
}

/** The highest room `film` looks at; the first film set comes far below it. */
const FILM_LIMIT = 1_000

const roomAt = (n: number, format: string): PracticeRoom => {
  const id = `battle-${format}-${String(n)}`
  return { n, id, background: backgroundOf(id) }
}

/** The room `value` names in `format`: a whole number from 1, or `film`. Throws on any other. */
export function roomOf(value: string, format: string): PracticeRoom {
  if (value === 'film') {
    for (let n = 1; n <= FILM_LIMIT; n += 1) {
      const room = roomAt(n, format)
      if (isFilmSet(room.background)) return room
    }
  }
  const n = /^\d+$/.test(value) ? Number(value) : 0
  if (n < 1) {
    throw new RangeError(
      `gen5-live-practice: --room takes film or a whole number from 1, not "${value}"`,
    )
  }
  return roomAt(n, format)
}

/** What the run starts with. */
export interface PracticeOptions {
  readonly frames: string
  readonly seed: number
  readonly minutes: number
  readonly client: ClientChoice
  /** The battle room; the server's next one when none is given. */
  readonly room?: PracticeRoom
  /** Tick the Gen 5 page's box that hides the pale disc in a film set. */
  readonly hideDisc: boolean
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
      room: { type: 'string' },
      'hide-disc': { type: 'boolean', default: false },
    },
  })
  const base = {
    frames: values.frames,
    seed: Number(values.seed),
    minutes: Number(values.minutes),
    client: parseClient(values.client),
    hideDisc: values['hide-disc'],
  }
  return values.room === undefined ? base : { ...base, room: roomOf(values.room, PRACTICE_FORMAT) }
}
