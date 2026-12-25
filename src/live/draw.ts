// A random answer for a double (#199): every pick that may answer for one place, and a draw of a
// pair that `answerAll` takes. The draw takes its chance as a function from a list to one of its
// members, so the specs' seeded generator and the practice battle's random player each bring their
// own. No game's rule: `aimsAt` and `answerAll` hold them.
import type { Protocol } from '@pkmn/protocol'

import { aimsAt, answerAll, type Gimmick, offerOf, type PlacePick, placesOf } from './answer.ts'

const SLOTS = [0, 1, 2, 3, 4, 5]
const PASS: PlacePick = { kind: 'pass' }

/** One member of a list, chosen by chance. */
export type Sample = <T>(list: readonly T[]) => T

/** Whether `request` asks for more than one place of the player's side. */
export const isDouble = (request: Protocol.Request): boolean => placesOf(request) > 1

/** The picks of the move in `slot` with `gimmick`, one for each target where it asks for one. */
export function movePicks(
  request: Protocol.MoveRequest,
  place: number,
  slot: number,
  gimmick?: Gimmick,
): PlacePick[] {
  const pick = { kind: 'move', slot, ...(gimmick === undefined ? {} : { gimmick }) } as const
  const aims = aimsAt(request, place, slot, gimmick)
  return aims.length === 0 ? [pick] : aims.map((target) => ({ ...pick, target }))
}

/** Every pick without a gimmick that may answer for `place`. */
export function placePicks(request: Protocol.Request, place: number): PlacePick[] {
  const switches = SLOTS.map((slot): PlacePick => ({ kind: 'switch', slot }))
  if (request.requestType === 'switch') return [...switches, PASS]
  if (request.requestType !== 'move') return []
  const moves = SLOTS.slice(0, 4).flatMap((slot) => movePicks(request, place, slot))
  return [...moves, ...switches, PASS]
}

/** A pair of picks with its choice, the request's ID left out. */
export interface DoublePick {
  readonly picks: readonly PlacePick[]
  readonly choice: string
}

/** The pair's choice without its request ID when `request` takes it. */
export function choiceOf(
  request: Protocol.Request,
  picks: readonly PlacePick[],
): string | undefined {
  const answer = answerAll(request, picks)
  return 'choice' in answer ? (answer.choice.split('|')[0] ?? '') : undefined
}

/** Every answer without a gimmick that a double's `request` takes. */
export const allPicks = (request: Protocol.Request): DoublePick[] =>
  placePicks(request, 0).flatMap((left) =>
    placePicks(request, 1).flatMap((right) => {
      const picks = [left, right]
      const choice = choiceOf(request, picks)
      return choice === undefined ? [] : [{ picks, choice }]
    }),
  )

/** The pair `picks` with the move at `place` taking the gimmick on offer there, every other time,
 * where the request takes it. A Tera stays undrawn: the seeds of the module's runs of Gen 9 give
 * the picks they gave. */
function withGimmick(
  request: Protocol.Request,
  picks: readonly PlacePick[],
  place: number,
  sample: Sample,
): readonly PlacePick[] {
  const pick = picks[place]
  const gimmick = offerOf(request, place, picks)
  if (request.requestType !== 'move' || pick?.kind !== 'move') return picks
  if (gimmick === undefined || gimmick === 'terastallize' || !sample([true, false])) return picks
  const pairs = movePicks(request, place, pick.slot, gimmick)
    .map((other) => picks.with(place, other))
    .filter((pair) => choiceOf(request, pair) !== undefined)
  return pairs.length === 0 ? picks : sample(pairs)
}

/** `picks` with the gimmicks drawn, the left place first. */
function drawn(request: Protocol.Request, picks: readonly PlacePick[], sample: Sample): DoublePick {
  const taking = withGimmick(request, withGimmick(request, picks, 0, sample), 1, sample)
  return { picks: taking, choice: choiceOf(request, taking) ?? '' }
}

/** How often a draw tries one pair of picks before it lists every answer. */
const TRIES = 60

/** An answer of a double's `request`, drawn by `sample`; none for a request that takes none. */
export function drawPick(request: Protocol.Request, sample: Sample): DoublePick | undefined {
  const [left, right] = [placePicks(request, 0), placePicks(request, 1)]
  for (let i = 0; i < TRIES; i += 1) {
    const picks = [sample(left), sample(right)]
    if (choiceOf(request, picks) !== undefined) return drawn(request, picks, sample)
  }
  const all = allPicks(request)
  return all.length === 0 ? undefined : drawn(request, sample(all).picks, sample)
}
