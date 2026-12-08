// The test replays the Gen 5 page offers (#111, #139, #167): the pages' list of example replays
// (src/web/replays.ts), singles then doubles, cut to the generations the Gen 5 backend plays
// (PLAYED_GENS), by the "[Gen N]" part of the format example-replays.json names. Each loads as its own chunk only when
// picked, from the page's own server. The picker opens on no replay.
import { PLAYED_GENS } from '../../gen5/backend/replay.ts'
import examples from '../example-replays.json'
import { EXAMPLE_REPLAYS } from '../replays'
import { NO_REPLAY } from './replay-words'

const FORMATS: Readonly<Record<string, { format: string } | undefined>> = examples

/** The generation a format names in its "[Gen N]" part, or nothing. */
function genOf(format: string | undefined): number | undefined {
  const gen = /^\[Gen (\d+)\]/.exec(format ?? '')?.[1]
  return gen === undefined ? undefined : Number(gen)
}

/** The example replays of a generation Black 2 plays, in the list's order, with their labels. */
export const GEN5_REPLAYS = EXAMPLE_REPLAYS.filter(({ id }) => {
  const gen = genOf(FORMATS[id]?.format)
  return gen !== undefined && PLAYED_GENS.includes(gen)
})

/** The picker's options: no replay first (lane plan D5), then each test replay of GEN5_REPLAYS by
 * label. */
export function replayOptions(): { value: string; text: string }[] {
  const replays = GEN5_REPLAYS.map(({ id, label }) => ({ value: id, text: label }))
  return [{ value: '', text: NO_REPLAY }, ...replays]
}
