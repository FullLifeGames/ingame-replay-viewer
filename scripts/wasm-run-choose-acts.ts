// The near side's act after a menu of a test replay played live (scripts/wasm-run-choose-plans.ts,
// #192): the log's next part shows what the player picked, and the keys make the game pick the
// same. A move's place comes from the request's moves, which the CHOOSE holds in their order; a
// member's row from the CHOOSE's order. Where the log shows no pick (a `cant`, a recharge, a mon
// that fell first) the keys pick the first move.
import { Dex, toID } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import type { ChooseOperands } from '../src/gen3/stream/choose.ts'
import type { BattleScript } from '../src/script/events.ts'
import { type MenuKeys, moveKeys, switchKeys } from './wasm-run-choose-keys.ts'

/** What a run's menus hold. */
export interface ActCount {
  menus: number
  /** Moves the CHOOSE did not hold, picked at the first place instead. */
  unshown: number
  tera: number
  /** Lists a switch's CHOOSE opened. */
  forced: number
}

export type NearAct =
  | { readonly kind: 'move'; readonly name: string; readonly tera: boolean }
  | { readonly kind: 'switch'; readonly name: string; readonly species: string }
  | { readonly kind: 'none' }

type SwitchAct = Extract<NearAct, { kind: 'switch' }>

const NEAR_LINE = /^\|(move|switch|cant|-terastallize)\|p1a: ([^|]*)\|?([^|]*)/

/** The near side's first act in the part `next`. */
export function nearAct(next: string): NearAct {
  let tera = false
  for (const line of next.split('\n')) {
    const [, kind, name = '', what = ''] = NEAR_LINE.exec(line) ?? []
    if (kind === undefined) continue
    if (kind === '-terastallize') tera = true
    else if (kind === 'move') return { kind, name: what, tera }
    else if (kind === 'switch') return { kind, name, species: what.split(',')[0] ?? '' }
    else return { kind: 'none' }
  }
  return { kind: 'none' }
}

/** A menu of the live battle: the act after it, its CHOOSE, the request and the log's script. */
export interface ActAt {
  readonly act: NearAct
  readonly choose: ChooseOperands
  readonly request: Protocol.Request
  readonly script: BattleScript
}

const speciesName = (species: string): string => Dex.species.get(species).name

// Before its first switch-in a member holds the species Team Preview showed as its name, which
// may leave its forme open (`Zamazenta-*`).
function switchTo({ choose, script }: ActAt, act: SwitchAct, count: ActCount): MenuKeys {
  const { name, species } = act
  const slot = script.teams.near.findIndex(
    (member) => member.name === name || speciesName(member.species) === speciesName(species),
  )
  const row = choose.order.indexOf(slot)
  if (slot < 0 || row < 0) throw new Error(`no row of the list holds ${name} (${species})`)
  if (choose.menu === 'switch') count.forced++
  return switchKeys({ row, slot, fromTurn: choose.menu === 'turn' })
}

function moveTo({ choose, request }: ActAt, name: string, tera: boolean, count: ActCount) {
  const moves = request.requestType === 'move' ? (request.active[0]?.moves ?? []) : []
  const place = moves.findIndex((move) => toID(move.id) === toID(name))
  if (place < 0) {
    count.unshown++
    return moveKeys(0)
  }
  const withTera = tera && choose.gimmick === 'tera'
  if (withTera) count.tera++
  return moveKeys(place, withTera ? 'terastallize' : undefined)
}

/** The keys of the menu `at` opens, counted into `count`. */
export function keysOf(at: ActAt, count: ActCount): MenuKeys {
  const { act, choose } = at
  if (act.kind === 'switch') return switchTo(at, act, count)
  if (choose.menu === 'switch') throw new Error('a switch’s list with no switch after it')
  if (act.kind === 'move') return moveTo(at, act.name, act.tera, count)
  return moveKeys(0)
}
