// A double's picks in the run through the add-on and in the run in the battle room (#251): the module
// run's picker (wasm-live-double-picks.ts), fed with what a viewer of the page knows. The CHOOSE of
// the open menu comes from the request and the picks before it, by the page's own rule
// (src/gen3/live-choose.ts), and the Pokémon standing from the request and the battle's log. After
// the last asked place the round gives the one answer that must go to Showdown. The practice picks
// (live-emerald-practice-picks.ts) load this module through Vite's module runner, since src/live/
// and src/gen3/ import without extensions.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { askedPlace, chooseOf } from '../src/gen3/live-choose.ts'
import { GIMMICK_WORDS } from '../src/gen3/live-gimmick.ts'
import { startOrder, targetOf } from '../src/gen3/live-pick.ts'
import { broughtOf, slotOf } from '../src/gen3/live-slots.ts'
import { POSITION } from '../src/gen3/stream/format.ts'
import { answerAll, type PlacePick } from '../src/live/answer.ts'
import { seededRandom } from './live-opponent.ts'
import { gimmickWish } from './live-emerald-practice-gimmick.ts'
import { actOf, DoublePicker, openPicks, type Place, reachable } from './wasm-live-double-picks.ts'
import type { MenuAct } from './wasm-live-battle.ts'
import type { ChooseOp } from './wasm-live-stream.ts'

const PASS: PlacePick = { kind: 'pass' }

/** The foe's places by the letter of the log's lines. */
const FOE_PLACES: ReadonlyMap<string, number> = new Map([
  ['a', POSITION.far],
  ['b', POSITION.farRight],
])

/** The lines that put a Pokémon at a place. */
const ARRIVES = new Set(['switch', 'drag', 'replace'])

const nearStanding = (request: Protocol.Request): number[] =>
  [POSITION.near, POSITION.nearRight].filter((_, place) => {
    const condition = request.side?.pokemon[place]?.condition
    return condition !== undefined && !condition.endsWith(' fnt')
  })

/** Ally Switch: the Pokémon of `from` goes to the place `to` (0 or 1), and the other to `from`. */
function swap(standing: Set<number>, from: number, to: number): void {
  const places = [...FOE_PLACES.values()]
  const other = places[to]
  if (other === undefined || other === from) return
  const [had, has] = [standing.has(from), standing.has(other)]
  for (const [place, stands] of [
    [other, had],
    [from, has],
  ] as const) {
    if (stands) standing.add(place)
    else standing.delete(place)
  }
}

/** Books what a line of the log says of the foe's places. */
function followFoe(standing: Set<number>, line: string, foe: string): void {
  const [, type = '', who = '', what = ''] = line.split('|')
  const place = who.startsWith(foe) ? FOE_PLACES.get(who.charAt(foe.length)) : undefined
  if (place === undefined) return
  if (type === 'faint') standing.delete(place)
  else if (type === 'swap') swap(standing, place, Number(what))
  else if (ARRIVES.has(type)) standing.add(place)
}

/** The positions with a Pokémon standing: the near side's by the request, the foe's by the lines of
 * the battle's log. */
export function standingOf(request: Protocol.Request, log: string): Set<number> {
  const foe = request.side?.id === 'p1' ? 'p2' : 'p1'
  const standing = new Set<number>()
  for (const line of log.split('\n')) followFoe(standing, line, foe)
  return new Set([...nearStanding(request), ...standing])
}

/** The pick that the menu's keys make, as Showdown's request counts it. */
function pickOf(at: Place, { keys }: MenuAct): PlacePick {
  const { end, slot, gimmick: started, target } = keys.want
  if (end === 'switch') return { kind: 'switch', slot: at.choose().order.indexOf(slot) }
  const { request, place } = at
  if (end !== 'move' || request.requestType !== 'move') throw new Error(`no pick by ${end}`)
  const gimmick = started ? GIMMICK_WORDS[at.choose().gimmick] : undefined
  const aimed = targetOf(request, place, { slot, gimmick }, target ?? -1)
  if ('reason' in aimed) throw new Error(`Showdown does not take the target of ${String(slot)}`)
  return { kind: 'move', slot, ...(gimmick === undefined ? {} : { gimmick }), ...aimed }
}

/** The menus of one request after the other, and the picks made so far for it. */
export class DoubleRound {
  private rqid: number | undefined
  private picks: readonly PlacePick[] = []
  private readonly species: readonly string[]

  /** `species` of the near team, in the order of Team Preview. */
  constructor(species: readonly string[]) {
    this.species = species
  }

  /** The menu that stands open for `request`, at the battle's `log`. */
  open(request: Protocol.Request, log: string): Place {
    if (request.rqid !== this.rqid) this.picks = []
    this.rqid = request.rqid
    const place = askedPlace(request, this.picks.length, this.picks)
    if (place === undefined) throw new Error('the request asks no further Pokémon')
    const team = this.species.map((species) => ({ species }))
    const rows = startOrder(team, request)
    const brought = broughtOf(rows)
    const order = rows.map((index) => slotOf(brought, index))
    const before = Array.from({ length: place }, (_, at) => this.picks[at] ?? PASS)
    const choose = chooseOf(request, order, { picks: before })
    if (choose === undefined) throw new Error('the request opens no menu')
    return {
      request,
      turn: 0,
      place,
      picks: before,
      choose: (): ChooseOp => ({ op: 'choose', ...choose }),
      standing: () => standingOf(request, log),
    }
  }

  /** Books the act of the menu `at`; the whole answer for Showdown once no Pokémon is left to
   * ask. A pick with no answer and B give none; B in the left list leaves that place empty, and B
   * at the right one leads back to the left. */
  made(at: Place, act: MenuAct): string | undefined {
    if (act.kind === 'back') this.picks = at.place === 0 ? [PASS] : []
    if (act.kind === 'back' || act.kind === 'bag' || act.kind === 'locked') return undefined
    const all = [...at.picks, pickOf(at, act)]
    if (askedPlace(at.request, all.length, all) !== undefined) {
      this.picks = all
      return undefined
    }
    this.picks = []
    const answer = answerAll(at.request, all)
    if ('reason' in answer) throw new Error(`the picks have no answer: ${answer.reason}`)
    return answer.choice
  }
}

/** The act of one menu, the Pokémon it asks, and the choice that must go out after it. */
export interface DoubleAct extends MenuAct {
  readonly place: number
  readonly name: string
  readonly choice: string | undefined
}

export const nameAt = ({ request, place }: Place): string =>
  request.side?.pokemon[place]?.name ?? ''

/** The near side's act for each menu of a double, by `seed`. */
export function doubleActor(
  species: readonly string[],
  seed: number,
): (request: Protocol.Request, log: string) => DoubleAct {
  const picker = new DoublePicker(seededRandom(seed), (at) => {
    const pick = gimmickWish({ ...at, reachable: reachable.bind(undefined, at) })
    return pick === undefined ? undefined : { pick }
  })
  const round = new DoubleRound(species)
  return (request, log) => {
    const at = round.open(request, log)
    const act = picker.act(at)
    return { ...act, place: at.place, name: nameAt(at), choice: round.made(at, act) }
  }
}

/** What the run in the battle room wants of a turn: both Pokémon aim at a foe and the right one
 * terastallizes, or the left one switches and the right one moves. A turn's menu that offers a Mega
 * Evolution or a Z-Move takes it first. A forced switch wants neither. */
export type RoomWant = 'aim' | 'switch' | 'forced'

/** A move that keeps its user in. */
function staysIn({ request, place }: Place, pick: PlacePick): boolean {
  if (request.requestType !== 'move' || pick.kind !== 'move') return false
  return Dex.moves.get(request.active[place]?.moves[pick.slot]?.id ?? '').selfSwitch === undefined
}

/** The picks of the menu that the wish prefers, best first. */
function wished(at: Place, want: RoomWant): PlacePick[][] {
  const open = openPicks(at)
  const moves = open.filter((pick) => staysIn(at, pick))
  const aimed = moves.filter((pick) => pick.kind === 'move' && (pick.target ?? 0) > 0)
  const switches = open.filter((pick) => pick.kind === 'switch')
  if (want === 'switch' && at.place === 0) return [switches, moves, open]
  return want === 'aim' ? [aimed, moves, open] : [moves, open]
}

/** The act of the menu `at` by the wish, else one by `random`. */
export function roomDoubleAct(at: Place, want: RoomWant, random: () => number): MenuAct {
  const gimmick =
    want === 'forced' ? undefined : gimmickWish({ ...at, reachable: reachable.bind(undefined, at) })
  if (gimmick !== undefined) return actOf(at, gimmick)
  const list = wished(at, want).find((picks) => picks.length > 0) ?? []
  const pick = list[Math.floor(random() * list.length)]
  if (pick === undefined) throw new Error('the menu has no pick')
  const offered = at.choose().gimmick === 'tera'
  const tera = want === 'aim' && at.place === 1 && pick.kind === 'move' && offered
  return actOf(at, tera ? { ...pick, gimmick: 'terastallize' } : pick)
}

/** How often a random move of the right Pokémon or the left one takes the Tera on offer. */
const TERA_SHARE = 0.15

/** The act of the menu `at` with any pick it can make, by `random`, for a whole battle (#258). */
export function randomDoubleAct(at: Place, random: () => number): MenuAct {
  const list = openPicks(at)
  const pick = list[Math.floor(random() * list.length)]
  if (pick === undefined) throw new Error('the menu has no pick')
  const offered = at.choose().gimmick === 'tera' && pick.kind === 'move' && random() < TERA_SHARE
  return actOf(at, offered ? { ...pick, gimmick: 'terastallize' } : pick)
}

/** The places of a double that the request asks about, the left one first. */
export function askedPlaces(request: Protocol.Request): number[] {
  const places: number[] = []
  for (let at = askedPlace(request); at !== undefined; at = askedPlace(request, at + 1))
    places.push(at)
  return places
}
