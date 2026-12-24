// The parts of the run in Showdown's battle room (#247) that read src/ modules of the pages and of
// the simulator, which import without extensions: the practice run's picks, a pick of a given kind,
// and the sentences the room's page says. scripts/gen5-room-run.ts loads it through Vite's module
// runner. Pure.
import type { PRNG } from '@pkmn/sim'

import { BLACK2 } from '../src/web/addon/room-game.ts'
import { keptLine } from '../src/web/gen5/room-kept.ts'
import { roomWords } from '../src/web/live/room-words.ts'
import { OWN_LINE, SENT_LINE } from '../src/web/practice/live-said.ts'
import { optionsOf } from './gen5-live-acts.ts'
import type { Option, Request } from './gen5-live-practice-picks.ts'

export * from './gen5-live-practice-picks.ts'

/** What the room's page says of a pick on Showdown, of a pick that went out, and of the kept file. */
export const ROOM_SAID = {
  own: roomWords(OWN_LINE),
  sent: roomWords(SENT_LINE),
  kept: keptLine(BLACK2.name),
} as const

/** A pick of `kind` by the seed among the answers `request` takes, another than `not`; none where
 * there is none, and no switch while the foe may trap the front. */
export function pickFor(
  request: Request,
  kind: Option['game']['kind'],
  prng: PRNG,
  not?: string,
): Option | undefined {
  const trapped = request.requestType === 'move' && request.active[0]?.maybeTrapped === true
  if (kind === 'switch' && trapped) return undefined
  const options = optionsOf(request).filter(({ game, choice }) => {
    return game.kind === kind && choice !== not
  })
  return options.length === 0 ? undefined : prng.sample(options)
}
