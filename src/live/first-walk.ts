// Who of the player's party the log of a running battle means, line by line (#260): the walk that
// first-request.ts takes back to the battle's first request for a move. It goes by the party of the
// request that is open now, whose members carry the most HP that a send-in's line shows too. Where
// the log leaves a doubt it throws `FirstUnknownError`: an Illusion of the player's that has been
// out, two alike that may both have come in, or a name that no member has.
import type { Protocol } from '@pkmn/protocol'

import type { Player } from '../script/types.ts'
import { sendInSwap } from './party.ts'
import { ILLUSION, mostOf, placeIn, type Step, stepOf } from './truth.ts'

type RequestMon = Protocol.Request.Pokemon

/** Why the first request cannot be had from the log: an own disguise, two alike, a forme with other
 * stats, or an order that the log and the request disagree on. */
export type FirstUnknown = 'disguise' | 'alike' | 'forme' | 'order'

/** The first request stays unknown because of the member `who`, by its species. */
export class FirstUnknownError extends Error {
  readonly why: FirstUnknown
  readonly who: string

  constructor(why: FirstUnknown, who: string) {
    super(`the battle's first request stays unknown (${why}: ${who})`)
    this.name = 'FirstUnknownError'
    this.why = why
    this.who = who
  }
}

/** The line at which the battle's first request for a move came. */
export const TURN_ONE = '|turn|1'

/** A line of the log after turn 1's, by its fields, and who of the party stood in each place. */
export interface Stood {
  readonly fields: readonly string[]
  readonly stands: readonly (number | undefined)[]
}

/** The walk through a log; every index counts in the party of the request of now. */
export interface Walk {
  /** The party's order at the first request. */
  readonly order: readonly number[]
  /** Who came in at each send-in of the side, the leads first. */
  readonly sendIns: readonly number[]
  /** The fields of each member's first send-in. */
  readonly entries: ReadonlyMap<number, readonly string[]>
  readonly head: readonly Stood[]
  readonly after: readonly Stood[]
  /** Who stands in each place at the end. */
  readonly stands: readonly (number | undefined)[]
}

/** Whether a send-in's line with the most HP `most` can be `mon`'s. The request lists no HP of a
 * fainted member, so any line can be its own, and twice as many of one under Dynamax. */
const canBe = ({ maxhp, fainted }: RequestMon, most: number): boolean =>
  fainted === true || maxhp === most || maxhp === 2 * most

const mostIn = ({ hp }: Step & { kind: 'in' }): number => Number(mostOf(hp))

/** Throws where a member with Illusion may have been out under another's name. */
function noDisguise(party: readonly RequestMon[], ins: readonly (Step & { kind: 'in' })[]): void {
  for (const { baseAbility, name, maxhp, fainted, speciesForme } of party) {
    if (baseAbility !== ILLUSION) continue
    const posed = ins.some((step) => step.name !== name && mostIn(step) === maxhp)
    if (fainted === true || posed) throw new FirstUnknownError('disguise', speciesForme)
  }
}

/** The member that each name of the send-ins means; throws where two of one name fit. */
function namesOf(party: readonly RequestMon[], ins: readonly (Step & { kind: 'in' })[]) {
  const names = new Map<string, number>()
  for (const step of ins) {
    const alike = party.flatMap((mon, who) => (mon.name === step.name ? [{ mon, who }] : []))
    const fits = alike.length === 1 ? alike : alike.filter(({ mon }) => canBe(mon, mostIn(step)))
    const who = fits[0]?.who
    if (who === undefined) throw new FirstUnknownError('order', step.name)
    const other = names.get(step.name) ?? who
    if (fits.length > 1 || other !== who) throw new FirstUnknownError('alike', step.name)
    names.set(step.name, who)
  }
  return names
}

/** What a step undoes in the order of the party. */
type Undo = (order: number[]) => number[]

const undoSwap =
  (place: number, to: number): Undo =>
  (order) =>
    sendInSwap(order, place, to)

/** The one who stood in `place` before goes back there, and the incoming one to where he went. */
const undoIn =
  (place: number, before: number): Undo =>
  (order) =>
    sendInSwap(order, place, order.indexOf(before))

/** Walks through `log` on the side of `player`, whose party is `party` now. Throws by name where
 * the log does not say for sure who came in. */
export function walkOf(log: string, player: Player, party: readonly RequestMon[]): Walk {
  const lines = log.split('\n')
  const steps = lines.map((line) => stepOf(line, player))
  const ins = steps.flatMap((step) => (step?.kind === 'in' ? [step] : []))
  noDisguise(party, ins)
  const names = namesOf(party, ins)
  const first = lines.indexOf(TURN_ONE)
  const stands: (number | undefined)[] = []
  const undos: Undo[] = []
  const entries = new Map<number, readonly string[]>()
  const stood = lines.map((line, at): Stood => {
    const step = steps[at]
    const fields = line.split('|')
    if (step?.kind === 'swap') {
      const { place, to } = step
      ;[stands[place], stands[to]] = [stands[to], stands[place]]
      if (at > first) undos.push(undoSwap(place, to))
    }
    if (step?.kind === 'in') {
      const who = names.get(step.name) ?? NaN
      const before = stands[step.place]
      if (at > first && before !== undefined) undos.push(undoIn(step.place, before))
      stands[step.place] = who
      if (!entries.has(who)) entries.set(who, fields)
    }
    return { fields, stands: [...stands] }
  })
  return {
    order: undos.reduceRight(
      (order, undo) => undo(order),
      party.map((_, at) => at),
    ),
    sendIns: ins.map(({ name }) => names.get(name) ?? NaN),
    entries,
    head: stood.slice(0, first),
    after: stood.slice(first + 1),
    stands,
  }
}

/** The member that `ident` names by its place, at `stood`'s line. */
export const whoAt = (
  { stands }: Pick<Stood, 'stands'>,
  ident: string | undefined,
  player: Player,
): number | undefined => (ident?.startsWith(player) ? stands[placeIn(ident)] : undefined)
