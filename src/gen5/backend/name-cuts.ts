// The names that a room of the game cuts short (#142, plan D11): a trainer's name past its
// battle buffer and a Pokémon's name past its nickname member, each listed once as a `name`
// fallback at the line where the log first shows it. The rooms and the cut follow the writes'
// rule (`trainerNameRooms`, `nameRoom`, `nameUnits`). The OT name repeats the trainer's name, so a
// trainer gets one row; the run's log notes each cut write as before (`name cut:`). Pure: the
// rooms and the terminator come in from build/gen5/bw2.json.
import { monNameWords, nameCutDetail, trainerNameWords } from '../../script/details-team.ts'
import type { Side } from '../../script/types.ts'
import type { EntryNumbers, PkmNumbers } from '../bw2-numbers.ts'
import { trainerNameRooms } from '../direct-park.ts'
import { entryConstant } from '../entry-field.ts'
import { type NameRoom, nameUnits } from '../game-string.ts'
import { NICKNAME, nameRoom } from '../pkm-members.ts'
import type { Gen5Fallback } from './fallbacks.ts'
import type { PartyMon } from './party-mon.ts'
import { PARK_SIDES } from './slots.ts'

/** How a row names a trainer's name: one rule for the font's and the room's. */
export const trainerNameWhat = (side: Side): string => trainerNameWords(side)

/** How an error names a Pokémon's name, by its side: an error has no log line beside it. */
const monNameWhat = (side: Side, species: string): string =>
  `the name of the ${side} side’s ${species}`

/** What the list needs of a battle: each trainer's name as written with the line of its `player`
 * event, and each side's party with the line where the log first shows each member. */
export interface NamesShown {
  readonly trainers: Readonly<Record<Side, { readonly text: string; readonly line: number }>>
  readonly parties: Readonly<Record<Side, readonly PartyMon[]>>
  readonly lines: Readonly<Record<Side, readonly number[]>>
}

/** A `name` fallback at `line` if `room` cuts `name`, naming the name as the game shows it. */
function cutOf(
  name: string,
  room: NameRoom,
  terminator: number,
  at: { line: number; what: string },
) {
  const { kept, cut } = nameUnits(name, room, terminator)
  if (cut === undefined) return []
  const shown = String.fromCodePoint(...kept)
  const fallback: Gen5Fallback = {
    line: at.line,
    kind: 'name',
    detail: nameCutDetail(at.what, name, shown),
  }
  return [fallback]
}

/** A `name` fallback for each trainer's and each Pokémon's name that its room cuts, near side
 * first, each side's trainer before its party. */
export function nameFallbacks(
  shown: NamesShown,
  numbers: { readonly entry: EntryNumbers; readonly pkm: PkmNumbers },
): Gen5Fallback[] {
  const terminator = entryConstant(numbers.entry, 'CHAR_EOM')
  const rooms = trainerNameRooms(numbers.entry)
  const nickname = nameRoom(numbers.pkm, NICKNAME)
  return (['near', 'far'] as const).flatMap((side) => {
    const { text, line } = shown.trainers[side]
    const trainer = cutOf(text, rooms[PARK_SIDES[side]], terminator, {
      line,
      what: trainerNameWhat(side),
    })
    const party = shown.parties[side].flatMap((mon, i) => {
      const at = shown.lines[side][i]
      const what = monNameWhat(side, mon.species)
      if (at === undefined) throw new Error(`no line of the log shows ${what}`)
      return cutOf(mon.name, nickname, terminator, { line: at, what: monNameWords(mon.species) })
    })
    return [...trainer, ...party]
  })
}
