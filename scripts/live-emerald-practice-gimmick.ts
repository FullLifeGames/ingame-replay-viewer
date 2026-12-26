// The gimmick that the runs through the add-on and in the battle room pick in the game (#252, #259):
// Mega Evolution, a Z-Move or Dynamax at the first menu that offers one, with a target of the foe's
// side where a double asks for one. Tera and Ultra Burst are not picked here; the runs' own wishes
// take Tera.
import type { Protocol } from '@pkmn/protocol'

import { offerOf, placeReason, type PlacePick } from '../src/live/answer.ts'
import { movePicks } from '../src/live/draw.ts'

/** The gimmicks that a run of the practice battle picks. */
const PICKED = ['mega', 'zmove', 'max'] as const

export interface GimmickAt {
  readonly request: Protocol.Request
  readonly place: number
  readonly picks: readonly PlacePick[]
  /** What the game's cursors reach; all of it in a single. */
  readonly reachable?: (pick: PlacePick) => boolean
}

const foeFirst = (pick: PlacePick): number =>
  pick.kind === 'move' && (pick.target ?? 0) > 0 ? 0 : 1

/** The move with the gimmick on offer at the menu, or none. */
export function gimmickWish(at: GimmickAt): PlacePick | undefined {
  const { request, place, picks, reachable = () => true } = at
  const offer = offerOf(request, place, picks)
  const wanted = PICKED.find((each) => each === offer)
  if (request.requestType !== 'move' || wanted === undefined) return undefined
  return [0, 1, 2, 3]
    .flatMap((slot) => movePicks(request, place, slot, wanted))
    .filter((pick) => placeReason(request, [...picks, pick], place) === undefined)
    .filter((pick) => reachable(pick))
    .toSorted((one, other) => foeFirst(one) - foeFirst(other))[0]
}
