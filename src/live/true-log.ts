// A running battle's log with the player's own side by its real names (#199): truth.ts says who came
// in at each send-in, and every ident of the side then names that member, by a name no other member
// has. A disguised Pokémon's send-in shows its own details too. The lines keep their places, so an
// event of the battle script points at the log as Showdown wrote it.

import { canShowAs, placeIn, stepOf } from './truth'
import type { Member, Step, Truth } from './truth'

export interface TrueLog {
  readonly log: string
  /** The name Showdown's log shows where a member with Illusion came in under another's, or as
   * another species under a name the two share, by the 0-based line of the send-in. */
  readonly poses: ReadonlyMap<number, string>
}

/** Who stands where as the log goes on, by member. */
interface Walk {
  readonly places: (number | undefined)[]
  /** The members that came in so far. */
  readonly stood: Set<number>
  readonly down: Set<number>
  readonly ailing: Set<number>
  /** The count of send-ins so far. */
  sendIns: number
}

/** The kinds of line that send a Pokémon in. */
const IN: ReadonlySet<string> = new Set(['switch', 'drag'])

/** Whether a condition such as `120/262 par` names a status, the mark of a faint aside. */
const hasStatus = (condition: string | undefined): boolean => / (?!fnt)/.test(condition ?? '')

/** The member a send-in at `step` brings in, or undefined where the truth's member cannot be the
 * one the line names. */
function comingIn({ members, sendIns }: Truth, walk: Walk, step: Step): number | undefined {
  if (step.kind !== 'in') return undefined
  const who = sendIns[walk.sendIns]
  walk.sendIns += 1
  const member = who === undefined ? undefined : members[who]
  return member && canShowAs(member, step.name) ? who : undefined
}

/** Follows a line before its idents are read: who comes in, and who faints. */
function follow(truth: Truth, walk: Walk, step: Step): void {
  if (step.kind === 'in') walk.places[step.place] = comingIn(truth, walk, step)
  const who = walk.places[step.place]
  if (who === undefined) return
  if (step.kind === 'in') walk.stood.add(who)
  if (step.kind === 'faint') walk.down.add(who)
}

/** Keeps which Pokémon in place has a status, from the line that gives it, cures it or sends it in
 * with one. */
function noteStatus({ player }: Truth, walk: Walk, line: string): void {
  const [, kind = '', ident = '', , condition] = line.split('|')
  const who = ident.startsWith(player) ? walk.places[placeIn(ident)] : undefined
  if (who === undefined) return
  if (kind === '-status' || (IN.has(kind) && hasStatus(condition))) walk.ailing.add(who)
  if (kind === '-curestatus') walk.ailing.delete(who)
}

/**
 * The member an ident without a place names (`p1: Skarmory`). Two alike share the name: the log
 * writes it for the one that fainted in place as a move finds the place empty, and for one that a
 * cure reaches on the bench, which has a status.
 */
function offField({ members }: Truth, walk: Walk, name: string): string {
  const alike = members.flatMap((member, who) => (member.name === name ? [who] : []))
  const { places, down, ailing, stood } = walk
  const benched = alike.filter((who) => !places.includes(who))
  const who =
    places.find((one) => one !== undefined && alike.includes(one) && down.has(one)) ??
    benched.find((one) => ailing.has(one)) ??
    benched.find((one) => stood.has(one)) ??
    alike[0]
  return (who === undefined ? undefined : members[who]?.ident) ?? name
}

/** `line` with each ident of the player's side by its member's own name. */
function renamed(truth: Truth, walk: Walk, line: string): string {
  const { player, members } = truth
  const idents = new RegExp(`(\\||\\] )${player}([abc]?): ([^|]*)`, 'g')
  return line.replace(idents, (all: string, before: string, letter: string, name: string) => {
    if (letter === '') return `${before}${player}: ${offField(truth, walk, name)}`
    const who = walk.places[placeIn(`${player}${letter}`)]
    const member = who === undefined ? undefined : members[who]
    return member === undefined ? all : `${before}${player}${letter}: ${member.ident}`
  })
}

/** `line`, a send-in, with `details` as the details it shows. */
function withDetails(line: string, details: string): string {
  const fields = line.split('|')
  fields[3] = details
  return fields.join('|')
}

/** The species in the details of a send-in's line or of a request. */
export const speciesIn = (details = ''): string => details.split(',', 1)[0] ?? ''

/** Whether the send-in `line`, which names `name`, shows `member` as another one. A Zoroark can
 * have the name of the member it copies; the species on the line differs then. */
const posing = (member: Member, name: string, line: string): boolean =>
  member.name !== name || speciesIn(line.split('|')[3]) !== speciesIn(member.details)

/** `log` with the player's side by the names `truth` gives it, whole or a part from its start. */
export function trueLog(truth: Truth, log: string): TrueLog {
  const walk: Walk = {
    places: [],
    stood: new Set(),
    down: new Set(),
    ailing: new Set(),
    sendIns: 0,
  }
  const poses = new Map<number, string>()
  const lines = log.split('\n').map((line, at) => {
    const step = stepOf(line, truth.player)
    if (step !== undefined) follow(truth, walk, step)
    noteStatus(truth, walk, line)
    const named = renamed(truth, walk, line)
    if (step?.kind === 'swap') {
      const { place, to } = step
      ;[walk.places[place], walk.places[to]] = [walk.places[to], walk.places[place]]
    }
    if (step?.kind !== 'in') return named
    const member = truth.members[walk.places[step.place] ?? -1]
    if (!member?.poses) return named
    if (posing(member, step.name, line)) poses.set(at, step.name)
    return withDetails(named, member.details)
  })
  return { log: lines.join('\n'), poses }
}
