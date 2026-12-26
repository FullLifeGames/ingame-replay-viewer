// Who really stands on the player's side of a running battle (#199). Showdown's log names the
// Pokémon that shows: Illusion's disguise to its owner too, and two alike by one name. The requests
// list the real party, the ones in place first, so the order of the next request says who came in.
// The truth follows the party's order from the first request for a move on. Where the log leaves
// more than one answer it waits for the request, and true-log.ts then gives the log with the real
// names, which `buildBattleScript` takes. Game-neutral: the far side stays as the log names it.

import type { Protocol } from '@pkmn/protocol'

import type { Player } from '../script/types'
import { hasEnded } from './battle'
import type { LiveBattle } from './battle'
import { FirstUnknownError } from './first-unknown'
import { sendInSwap } from './party'

type RequestMon = Protocol.Request.Pokemon

/** The ability that poses as another member, by its ID in a request. */
export const ILLUSION = 'illusion'

/** A member of the player's party, as the first request for a move lists it. */
export interface Member {
  /** A name no other member has: its name, or for the second of two alike "Skarmory (2)". It
   * stands in the true log's idents alone, never in a text of a game. */
  readonly ident: string
  /** Its name in Showdown's log and requests. */
  readonly name: string
  /** Its details as a switch line writes them. */
  readonly details: string
  /** Whether Illusion can show it as another member. */
  readonly poses: boolean
  readonly mon: RequestMon
}

/** The members of a party in a request's order, each with a name of its own. */
export function membersOf(party: readonly RequestMon[]): Member[] {
  const taken = new Set<string>()
  return party.map((mon) => {
    const { name, details, baseAbility } = mon
    let ident = name
    for (let count = 2; taken.has(ident); count += 1) ident = `${name} (${String(count)})`
    taken.add(ident)
    return { ident, name, details, poses: baseAbility === ILLUSION, mon }
  })
}

/** The player's side of a running battle, as far as its log and its requests settle it. */
export interface Truth {
  readonly player: Player
  /** The members in the first request's order; every index below counts in it. */
  readonly members: readonly Member[]
  /** How many Pokémon the side has in place. */
  readonly fronts: number
  /** The member at each place of Showdown's party now, the ones in place first. */
  readonly order: readonly number[]
  /** The members that fainted. */
  readonly down: ReadonlySet<number>
  /** The members that Revival Blessing brought back and that have not come in since. */
  readonly revived: ReadonlySet<number>
  /** Who came in at each of the side's send-ins, in the log's order, the leads first. */
  readonly sendIns: readonly number[]
  /** How many steps of the log (`stepsOf`) the truth holds. */
  readonly steps: number
  /** Each member's HP in the last request, as a switch line writes it. */
  readonly hp: readonly string[]
}

/** What a line of the log does to who stands in a place of the side: a switch or a drag brings a
 * Pokémon in, with the name and the HP it shows, one faints, two allies swap their places, or
 * Revival Blessing brings one back, which stands in no place. */
type Change =
  | { readonly kind: 'in'; readonly name: string; readonly hp: string }
  | { readonly kind: 'faint' }
  | { readonly kind: 'swap'; readonly to: number }
  | { readonly kind: 'revive'; readonly name: string }

/** A change at a place of the side, or at -1 for one off the field. */
export type Step = Change & { readonly place: number }

/** The letters by which an ident names the places of a side. */
const PLACES = 'abc'

/** The place an ident names (`p1b: Zapdos`), or -1. */
export const placeIn = (ident: string): number => PLACES.indexOf(ident.charAt(2) || '-')

/** The HP of a condition such as `120/262 par`, without the status. */
const hpOf = (condition: string): string => condition.split(' ', 1)[0] ?? ''

/** The name in an ident, with a place (`p1b: Zapdos`) or without one (`p1: Zapdos`). */
const nameIn = (ident: string): string => ident.slice(ident.indexOf(': ') + 2)

/** A send-in's line by its fields: the kind, the ident, the details, the condition. */
const arrival = ([, , ident = '', , condition = '']: readonly string[]): Change => ({
  kind: 'in',
  name: nameIn(ident),
  hp: hpOf(condition),
})

/** The change each kind of line makes, from its fields. A swap names the other place by its number
 * or by the ally in it. A heal off the field is Revival Blessing's (`stepOf`). */
const CHANGES: ReadonlyMap<string | undefined, (fields: readonly string[]) => Change> = new Map([
  ['switch', arrival],
  ['drag', arrival],
  ['faint', (): Change => ({ kind: 'faint' })],
  ['-heal', ([, , ident = '']): Change => ({ kind: 'revive', name: nameIn(ident) })],
  [
    'swap',
    ([, , , to = '']): Change => ({ kind: 'swap', to: /^\d/.test(to) ? Number(to) : placeIn(to) }),
  ],
])

/** The step `line` makes on `player`'s side, if any. */
export function stepOf(line: string, player: Player): Step | undefined {
  const fields = line.split('|')
  const [, kind, ident = ''] = fields
  const change = CHANGES.get(kind)
  const place = placeIn(ident)
  if (change === undefined || !ident.startsWith(player)) return undefined
  const made = change(fields)
  return (place === -1) === (made.kind === 'revive') ? { ...made, place } : undefined
}

const stepsOf = (log: string, player: Player): Step[] =>
  log.split('\n').flatMap((line) => stepOf(line, player) ?? [])

/** Whether a send-in the log names `name` can be `member`'s. */
export const canShowAs = (member: Member, name: string): boolean =>
  member.name === name || member.poses

/** The most HP in an HP such as `120/262`. */
export const mostOf = (hp: string): string | undefined => hp.split('/')[1]

/** Who came in at each of `steps`, the send-ins up to the first request for a move, whose `party`
 * has the ones in place first. The last one in at a place stands there. One before it left again
 * ahead of turn 1, as by an Eject Pack, and is on the bench: its line shows its name, or a
 * disguise's, and its own maximum HP. */
function leadsOf(members: readonly Member[], hp: readonly string[], steps: readonly Step[]) {
  const ins = steps.flatMap((step) => (step.kind === 'in' ? [step] : []))
  return ins.map((step, at) => {
    const { place, name } = step
    if (!ins.slice(at + 1).some((later) => later.place === place)) return place
    const standing = new Set(ins.map((other) => other.place))
    const left = members.flatMap((member, who) =>
      !standing.has(who) && canShowAs(member, name) ? [who] : [],
    )
    const fits = left.filter((who) => mostOf(hp[who] ?? '') === mostOf(step.hp))
    const named = (who: number) => members[who]?.name === name
    return fits.find(named) ?? fits[0] ?? left.find(named) ?? place
  })
}

/** The truth at the battle's first request for a move, whose order names the leads. */
export function truthOf({ log, player, request }: LiveBattle): Truth {
  if (player === undefined || request?.requestType !== 'move') {
    throw new Error("the truth of the player's side begins at a request for a move")
  }
  const steps = stepsOf(log, player)
  const members = membersOf(request.side.pokemon)
  const hp = members.map(({ mon }) => hpOf(mon.condition))
  return {
    player,
    members,
    fronts: request.active.length,
    order: members.map((_, at) => at),
    down: new Set(),
    revived: new Set(),
    sendIns: leadsOf(members, hp, steps),
    steps: steps.length,
    hp,
  }
}

/** One way the steps can have gone: the party after them, who came in, and how well the HP in the
 * lines of its send-ins fit those members (`fitOf`). */
interface Route {
  readonly order: readonly number[]
  readonly down: ReadonlySet<number>
  readonly revived: ReadonlySet<number>
  readonly sendIns: readonly number[]
  readonly fits: number
  /** Other send-ins that fit as well as these. */
  readonly rival?: readonly number[]
}

/** How well the HP of a send-in's line fits those a member had in the last request: both numbers,
 * or the most alone, since its HP may have changed after that request (#260). */
function fitOf(had: string | undefined, shown: string): number {
  if (had === shown) return 2
  return mostOf(had ?? '') === mostOf(shown) ? 1 : 0
}

const without = (members: ReadonlySet<number>, who: number): ReadonlySet<number> =>
  new Set([...members].filter((other) => other !== who))

/** The ways a send-in at `step` can go on from `route`: each benched member that can show the
 * step's name, and the one that fainted in the place itself and is back (#258). */
function sentIn({ members, fronts, hp }: Truth, route: Route, step: Step): Route[] {
  const { order, down, revived, sendIns, fits } = route
  const { place } = step
  if (step.kind !== 'in') return []
  return order.flatMap((who, slot) => {
    const member = members[who]
    const free = slot >= fronts || (slot === place && revived.has(who))
    if (!free || down.has(who) || !member || !canShowAs(member, step.name)) return []
    return [
      {
        ...route,
        order: sendInSwap(order, place, slot),
        revived: without(revived, who),
        sendIns: [...sendIns, who],
        fits: fits + fitOf(hp[who], step.hp),
      },
    ]
  })
}

/** The ways Revival Blessing can go on from `route`: each fainted member by `name`, or none where
 * the heal is another's. */
function broughtBack({ members }: Truth, route: Route, name: string): Route[] {
  const { down, revived } = route
  const back = [...down].filter((who) => members[who]?.name === name)
  if (back.length === 0) return [route]
  return back.map((who) => ({
    ...route,
    down: without(down, who),
    revived: new Set([...revived, who]),
  }))
}

/** The ways `route` can go on by `step`. */
function goOn(truth: Truth, route: Route, step: Step): Route[] {
  const { order, down } = route
  const { place } = step
  if (step.kind === 'swap') return [{ ...route, order: sendInSwap(order, place, step.to) }]
  if (step.kind === 'revive') return broughtBack(truth, route, step.name)
  if (step.kind === 'faint') {
    return [{ ...route, down: new Set([...down, ...order.slice(place, place + 1)]) }]
  }
  return sentIn(truth, route, step)
}

/** The routes that end in different parties, the one with the most fitting HP for each. A tie keeps
 * the first and notes the other as its rival. */
function distinct(routes: readonly Route[]): Route[] {
  const best = new Map<string, Route>()
  for (const route of routes) {
    const key = JSON.stringify([route.order, [...route.down]])
    const other = best.get(key)
    if (other === undefined || route.fits > other.fits) best.set(key, route)
    else if (route.fits === other.fits) best.set(key, { rival: route.sendIns, ...other })
  }
  return [...best.values()]
}

/** The ways `steps` can have gone since `truth`; throws by the name of a Pokémon that no benched
 * member can be. `sure` says whether the steps leave one way alone. */
function routesOf(truth: Truth, steps: readonly Step[]): { routes: Route[]; sure: boolean } {
  const { order, down, revived } = truth
  let routes: Route[] = [{ order, down, revived, sendIns: [], fits: 0 }]
  let sure = true
  for (const step of steps) {
    const next = routes.flatMap((route) => goOn(truth, route, step))
    if (next.length === 0) {
      const name = step.kind === 'in' ? step.name : 'a Pokémon'
      throw new Error(`the log sends in ${name}, and no member on your bench can be it`)
    }
    sure &&= next.length === 1
    routes = distinct(next)
  }
  return { routes, sure }
}

/** The route that fits the request's `party`: its names in their order, then the HP of the
 * send-ins; the HP alone with no party. */
function bestOf(truth: Truth, routes: readonly Route[], party?: readonly RequestMon[]): Route {
  const named = ({ order }: Route) =>
    party === undefined || order.every((who, at) => truth.members[who]?.name === party[at]?.name)
  const [best, other] = routes.filter(named).sort((a, b) => b.fits - a.fits)
  if (best === undefined) {
    throw new Error('Showdown lists your party in an order the log does not give')
  }
  return other?.fits === best.fits ? { rival: other.sendIns, ...best } : best
}

/** The route from `truth` through the rest of `battle`'s log; undefined while the log leaves more
 * than one and the request has not come. */
function routeAfter(truth: Truth, { log, request }: LiveBattle): Route | undefined {
  const party = request?.side?.pokemon
  const { routes, sure } = routesOf(truth, stepsOf(log, truth.player).slice(truth.steps))
  if (!sure && party === undefined && !hasEnded(log)) return undefined
  return bestOf(truth, routes, party)
}

/** The truth after `battle`'s log and request, from the truth before them; undefined while the log
 * leaves more than one answer and the request has not come. The battle's end brings no request, so
 * the HP settles it there. Throws by name where the log or the request does not fit the party. */
export function truthAfter(truth: Truth, battle: LiveBattle): Truth | undefined {
  const route = routeAfter(truth, battle)
  return route && settled(truth, battle, route)
}

/** `truthAfter` for a page that comes late (#260): one pass from the battle's first request to the
 * request of now, with none of those between. Only the most HP of a send-in tells there, and where
 * another way fits as well it throws `FirstUnknownError`. */
export function lateTruth(first: Truth, battle: LiveBattle): Truth | undefined {
  const most = first.hp.map((hp) => `/${mostOf(hp) ?? ''}`)
  const route = routeAfter({ ...first, hp: most }, battle)
  if (route === undefined) return undefined
  noRival(first, route)
  return settled(first, battle, route)
}

/** Throws where `route` has a rival, by the disguise or the two alike between them. */
function noRival({ members }: Truth, { sendIns, rival = [] }: Route): void {
  const between = rival.flatMap((who, at) => (who === sendIns[at] ? [] : [who, sendIns[at] ?? who]))
  if (between.length === 0) return
  const poser = between.map((who) => members[who]).find((member) => member?.poses)
  if (poser !== undefined) throw new FirstUnknownError('disguise', poser.mon.speciesForme)
  throw new FirstUnknownError('alike', members[between[0] ?? NaN]?.name ?? '')
}

/** `truth` after `battle` by `route`, with what the request lists of the party. */
function settled(truth: Truth, { log, request }: LiveBattle, route: Route): Truth {
  const { order, down, revived, sendIns } = route
  const party = request?.side?.pokemon
  const now = {
    ...truth,
    order,
    down,
    revived,
    sendIns: [...truth.sendIns, ...sendIns],
    steps: stepsOf(log, truth.player).length,
  }
  if (party === undefined) return now
  const listed = (who: number) => party[order.indexOf(who)]
  return {
    ...now,
    down: new Set(order.filter((who) => listed(who)?.fainted === true)),
    hp: truth.hp.map((before, who) => hpOf(listed(who)?.condition ?? before)),
  }
}

/** `truth` after each of `battles`, the same battle message by message: one it must wait at leaves
 * it as it was. */
export const truthOver = (truth: Truth, battles: readonly LiveBattle[]): Truth =>
  battles.reduce((now, battle) => truthAfter(now, battle) ?? now, truth)
