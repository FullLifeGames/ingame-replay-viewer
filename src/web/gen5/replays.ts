// The test replays the Gen 5 page offers (#111, #139, #167): the pages' list of example replays
// (src/web/replays.ts), cut to the generations the Gen 5 backend plays (PLAYED_GENS), by the
// "[Gen N]" part of the format example-replays.json names. The singles stand by generation (#204),
// each generation in the list's order, then the doubles. Each loads as its own chunk only when
// picked, from the page's own server. The picker opens on no replay.
import { PLAYED_GENS } from '../../gen5/backend/replay.ts'
import examples from '../example-replays.json'
import { DOUBLES_REPLAYS, TEST_REPLAYS } from '../replays'
import { NO_REPLAY } from './replay-words'

const FORMATS: Readonly<Record<string, { format: string } | undefined>> = examples

/** The generation a format names in its "[Gen N]" part, or nothing. */
function genOf(format: string | undefined): number | undefined {
  const gen = /^\[Gen (\d+)\]/.exec(format ?? '')?.[1]
  return gen === undefined ? undefined : Number(gen)
}

/** The generation a replay's format names, or 0 for one that names none (the filter drops it). */
const genOfReplay = ({ id }: { id: string }): number => genOf(FORMATS[id]?.format) ?? 0

const played = (replays: typeof TEST_REPLAYS) =>
  replays.filter((replay) => PLAYED_GENS.includes(genOfReplay(replay)))

/** The example replays of a generation Black 2 plays, with their labels: the singles by
 * generation, each generation in the list's order (a stable sort), then the doubles. */
export const GEN5_REPLAYS = [
  ...played(TEST_REPLAYS).toSorted((a, b) => genOfReplay(a) - genOfReplay(b)),
  ...played(DOUBLES_REPLAYS),
]

/** The picker's options: no replay first (lane plan D5), then each test replay of GEN5_REPLAYS by
 * label. */
export function replayOptions(): { value: string; text: string }[] {
  const replays = GEN5_REPLAYS.map(({ id, label }) => ({ value: id, text: label }))
  return [{ value: '', text: NO_REPLAY }, ...replays]
}
