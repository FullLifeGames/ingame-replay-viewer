// A random answer for a double (#199): every pick that may answer for one place, and a draw of a
// pair that `answerAll` takes. The draw takes its chance as a function from a list to one of its
// members, so the specs' seeded generator and the practice battle's random player each bring their
// own. No game's rule: `aimsAt` and `answerAll` hold them.
import type { Protocol } from '@pkmn/protocol'

import { aimsAt, answerAll, type PlacePick } from './answer.ts'

const SLOTS = [0, 1, 2, 3, 4, 5]
const PASS: PlacePick = { kind: 'pass' }

/** One member of a list, chosen by chance. */
export type Sample = <T>(list: readonly T[]) => T

/** Whether `request` asks for more than one place of the player's side. */
export function isDouble(request: Protocol.Request): boolean {
  if (request.requestType === 'move') return request.active.length > 1
  return request.requestType === 'switch' && request.forceSwitch.length > 1
}

/** Every pick that may answer for `place`. */
export function placePicks(request: Protocol.Request, place: number): PlacePick[] {
  const switches = SLOTS.map((slot): PlacePick => ({ kind: 'switch', slot }))
  if (request.requestType === 'switch') return [...switches, PASS]
  if (request.requestType !== 'move') return []
  const moves = SLOTS.slice(0, 4).flatMap((slot): PlacePick[] => {
    const aims = aimsAt(request, place, slot)
    if (aims.length === 0) return [{ kind: 'move', slot }]
    return aims.map((target) => ({ kind: 'move', slot, target }))
  })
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

/** Every answer that a double's `request` takes. */
export const allPicks = (request: Protocol.Request): DoublePick[] =>
  placePicks(request, 0).flatMap((left) =>
    placePicks(request, 1).flatMap((right) => {
      const picks = [left, right]
      const choice = choiceOf(request, picks)
      return choice === undefined ? [] : [{ picks, choice }]
    }),
  )

/** How often a draw tries one pair of picks before it lists every answer. */
const TRIES = 60

/** An answer of a double's `request`, drawn by `sample`; none for a request that takes none. */
export function drawPick(request: Protocol.Request, sample: Sample): DoublePick | undefined {
  const [left, right] = [placePicks(request, 0), placePicks(request, 1)]
  for (let i = 0; i < TRIES; i += 1) {
    const picks = [sample(left), sample(right)]
    const choice = choiceOf(request, picks)
    if (choice !== undefined) return { picks, choice }
  }
  const all = allPicks(request)
  return all.length === 0 ? undefined : sample(all)
}
