// The player's picks against Showdown's own log of the battle (#247): what a choice names in the
// open request, and what the log says the player's Pokémon did in that turn. The run reads the log in
// the other player's window, which knows nothing of our page. Pure.
import { toID } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

/** A pick by the names of Showdown's log: the move, or the species sent in. */
export interface Made {
  readonly kind: 'move' | 'switch'
  readonly name: string
  /** The species that the log may name a switch to a Pokémon with Illusion by instead. */
  readonly disguise?: readonly string[]
}

/** What the log shows of a player's turn: the pick, or why no line shows it. */
export type Shown = Made | { readonly kind: 'none'; readonly why: string }

const speciesOf = (details: string) => details.split(',')[0] ?? ''

/** The move that the log names for a pick at `place`: with a Z-Move the request's own entry. */
function moveAt(request: Protocol.Request, side: number, place: number, z: boolean) {
  if (request.requestType !== 'move') return undefined
  const active = request.active[side]
  return (z ? active?.zMoves?.[place] : active?.moves[place]) ?? undefined
}

type Member = Protocol.Request.Pokemon

const hasIllusion = (mon: Member | undefined): boolean => toID(mon?.baseAbility) === 'illusion'

/** A switch of a choice: the place, and the party slot that comes into it, both from 0. */
type Swap = readonly [place: number, slot: number]

const swapped = (party: readonly Member[], [place, slot]: Swap): Member[] =>
  party.map((mon, i) => party[i === place ? slot : i === slot ? place : i] ?? mon)

/** The species that Illusion may take as its Pokémon comes in by `own`: the last one behind it that
 * has not fainted, before or after the other place's switch of the same choice. */
function disguises(party: readonly Member[], own: Swap, others: readonly Swap[]): string[] {
  return [party, ...others.map((other) => swapped(party, other))].flatMap((before) => {
    const behind = swapped(before, own).slice(own[0] + 1)
    const last = behind.findLast(({ condition }) => !condition.endsWith(' fnt'))
    return last === undefined ? [] : [last.speciesForme]
  })
}

/** A switch to the party slot `slot` at `place`, whose choice also holds `parts`. */
function switchTo(party: readonly Member[], own: Swap, parts: readonly string[]) {
  const mon = party[own[1]]
  if (mon === undefined) return undefined
  const made = { kind: 'switch', name: mon.speciesForme } as const
  if (!hasIllusion(mon)) return made
  const others = parts.flatMap((part, place): Swap[] => {
    const [kind, at] = part.split(' ')
    return kind === 'switch' && place !== own[0] ? [[place, Number(at) - 1]] : []
  })
  return { ...made, disguise: disguises(party, own, others) }
}

/** What `choice` (`move 2`, `switch 3`, a double's `move 1 2` for its place `side`, or the whole
 * choice of both) picks in `request`, whose number may stand behind it (`move 2|4`). */
export function madeOf(request: Protocol.Request, choice: string, side = 0): Made {
  const parts = choice.replace(/\|\d+$/, '').split(', ')
  const [kind, at, ...rest] = (parts[parts.length > 1 ? side : 0] ?? '').split(' ')
  const place = Number(at) - 1
  const move = kind === 'move' ? moveAt(request, side, place, rest.includes('zmove')) : undefined
  if (move !== undefined) return { kind: 'move', name: move.name }
  const party = request.side?.pokemon ?? []
  const made = kind === 'switch' ? switchTo(party, [side, place], parts) : undefined
  if (made !== undefined) return made
  throw new Error(`the request holds no ${choice}`)
}

/** The lines of turn `turn`, and whether the log went past it. */
function linesOf(
  log: readonly string[],
  turn: number,
): { lines: readonly string[]; over: boolean } {
  const start = log.lastIndexOf(`|turn|${String(turn)}`)
  if (start < 0) return { lines: [], over: false }
  const rest = log.slice(start + 1)
  const end = rest.findIndex((line) => /^\|(?:turn|win|tie)(?:\||$)/.test(line))
  return end < 0 ? { lines: rest, over: false } : { lines: rest.slice(0, end), over: true }
}

/** Whose lines are read: a side (`p1`) or a double's place (`p1a`), and with `name` the Pokémon of
 * that nickname alone, since Ally Switch moves it to the other place. */
export interface By {
  readonly side: string
  readonly name?: string | undefined
}

/** A double's place as the log names it, `p1a` for the left one. */
export const placeBy = (side: string, place: number): By => ({
  side: `${side}${'ab'[place] ?? ''}`,
})

/** Whose lines show the move of the Pokémon at `place` of a double: those of its nickname, or those
 * of its place where a Pokémon in place has Illusion, whose lines go by another's name. */
export function moverOf({ side }: Protocol.Request, id: string, place: number): By {
  const inPlace = side?.pokemon.slice(0, 2) ?? []
  if (inPlace.some(hasIllusion)) return placeBy(id, place)
  return { side: id, name: inPlace[place]?.name }
}

const isBy = (who: string, { side, name }: By): boolean =>
  who.startsWith(side) && (name === undefined || who.endsWith(`: ${name}`))

/** What a line shows of the pick of `by`. */
function shownBy(line: string, by: By): Shown | undefined {
  const [, type = '', who = '', what = ''] = line.split('|')
  if (!isBy(who, by)) return undefined
  if (type === 'move') return { kind: 'move', name: what }
  if (type === 'switch') return { kind: 'switch', name: speciesOf(what) }
  if (type === 'cant') return { kind: 'none', why: `could not move (${what})` }
  return type === 'faint' ? { kind: 'none', why: 'fainted before its move' } : undefined
}

/** What the log shows of the pick of `by` in turn `turn`; none while the turn has not shown it. */
export function shownIn(log: readonly string[], turn: number, by: string | By): Shown | undefined {
  const { lines, over } = linesOf(log, turn)
  for (const line of lines) {
    const shown = shownBy(line, typeof by === 'string' ? { side: by } : by)
    if (shown !== undefined) return shown
  }
  return over ? { kind: 'none', why: 'no line of its own' } : undefined
}

/** Whom the move of `by` aimed at in turn `turn`, and whether it terastallized. A `[still]` move
 * line names no target, so its `-anim` line does, as for Solar Beam in the sun. A charging turn or a
 * failed move has neither, and the target is undefined. */
export function marksOf(log: readonly string[], turn: number, by: By) {
  const own = linesOf(log, turn)
    .lines.map((line) => line.split('|'))
    .filter(([, , who = '']) => isBy(who, by))
  const at = own.findIndex(([, type]) => type === 'move')
  const [, , , move, aimed] = own[at] ?? []
  const anim = own.slice(at + 1).find(([, type, , what]) => type === '-anim' && what === move)
  // A move with no one left to aim at writes `null` in the target's place.
  const target = [aimed, anim?.[4]].find((each) => each?.startsWith('p'))
  return { target, tera: own.some(([, type]) => type === '-terastallize') }
}

/** The request names Hidden Power with its type and power, the log without. */
const HIDDEN_POWER = 'hiddenpower'

/** Whether the log shows `made`: `as made`, `other`, or `unseen` where no line can. */
export function standing(made: Made, shown: Shown): 'as made' | 'other' | 'unseen' {
  if (shown.kind === 'none') return 'unseen'
  const [want, got] = [toID(made.name), toID(shown.name)]
  const posed = made.disguise?.some((name) => toID(name) === got) === true
  const same = posed || want === got || (got === HIDDEN_POWER && want.startsWith(HIDDEN_POWER))
  return made.kind === shown.kind && same ? 'as made' : 'other'
}

export const saidOf = (one: Shown): string =>
  one.kind === 'none' ? one.why : `${one.kind} ${one.name}`
