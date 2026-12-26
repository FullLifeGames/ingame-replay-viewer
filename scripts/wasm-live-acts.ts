// What the near side does at each menu of the module's live battle (scripts/wasm-live.ts, #194):
// seeded random picks that Showdown's request allows, as the random player of the practice battle
// makes them, and two picks that have no answer, each once: the Bag at the second turn, and a move
// the Choice Band locks, the first time the request shows one. A refusal opens the menu again, and
// the next pick is an allowed one. A run may steer its allowed picks by a wish
// (live-emerald-practice-picks.ts). The menu's keys name a member by its row in the request and its
// slot in the team, the game's own two orders.
import type { Protocol } from '@pkmn/protocol'

import type { PlayerPick } from '../src/live/answer.ts'
import { asksRevival } from '../src/live/revival.ts'
import { startOrder } from '../src/gen3/live-pick.ts'
import { allowedPick } from './live-opponent.ts'
import { bagKeys, type MenuKeys, moveKeys, reviveKeys, switchKeys } from './wasm-run-choose-keys.ts'

/** The turn whose menu opens the Bag first, by the turns' menus so far. */
const BAG_AT = 2

/** One menu's act: what it stands for in the run's report, and its keys. */
export interface NearAct {
  readonly kind: 'move' | 'switch' | 'forced' | 'revive' | 'bag' | 'locked'
  readonly keys: MenuKeys
  /** The keys leave a Z view before the pick. */
  readonly out?: true
}

/** The first move place the request shows as disabled, or -1. */
const lockedPlace = ({ active }: Protocol.MoveRequest): number =>
  (active[0]?.moves ?? []).findIndex((move) => 'disabled' in move && move.disabled)

/** The pick a run wants, with the move place whose Z view it opens and leaves first (#252). */
interface Wished extends PlayerPick {
  readonly out?: number | undefined
}

/** The pick a run wants at a request, or none to leave it to chance. */
export type Wish = (request: Protocol.Request) => Wished | undefined

export class NearActor {
  private turns = 0
  private lockTried = false
  private readonly team: readonly { readonly species: string }[]
  private readonly random: () => number
  private readonly wish: Wish

  /** `team` is the species of each party slot. */
  constructor(team: readonly string[], random: () => number, wish: Wish = () => undefined) {
    this.team = team.map((species) => ({ species }))
    this.random = random
    this.wish = wish
  }

  /** The act for the menu that `request` opened. */
  act(request: Protocol.Request): NearAct {
    return (
      (request.requestType === 'move' ? this.unanswered(request) : undefined) ??
      this.allowed(request)
    )
  }

  private unanswered(request: Protocol.MoveRequest): NearAct | undefined {
    this.turns += 1
    if (this.turns === BAG_AT) return { kind: 'bag', keys: bagKeys() }
    const locked = lockedPlace(request)
    if (this.lockTried || locked < 0) return undefined
    this.lockTried = true
    return { kind: 'locked', keys: moveKeys(locked) }
  }

  private allowed(request: Protocol.Request): NearAct {
    const pick: Wished | undefined = this.wish(request) ?? allowedPick(request, this.random)
    if (pick === undefined) throw new Error(`no pick for the request ${JSON.stringify(request)}`)
    return actOfPick(request, pick, this.team)
  }
}

/** The menu's keys that make `pick`: a move with its gimmick, or a member by its row in the request
 * and its slot in `team`. */
export function actOfPick(
  request: Protocol.Request,
  pick: Wished,
  team: readonly { readonly species: string }[],
): NearAct {
  if (pick.kind !== 'move') return switchTo(request, pick, team)
  const { slot, gimmick, out } = pick
  const keys = moveKeys(slot, gimmick, undefined, out)
  return { kind: 'move', keys, ...(out === undefined ? {} : { out: true }) }
}

function switchTo(
  request: Protocol.Request,
  { slot: row }: PlayerPick,
  team: readonly { readonly species: string }[],
): NearAct {
  const slot = startOrder(team, request)[row]
  if (slot === undefined) throw new Error(`the request has no row ${String(row)}`)
  if (asksRevival(request)) return { kind: 'revive', keys: reviveKeys({ row, slot }) }
  const fromTurn = request.requestType === 'move'
  return { kind: fromTurn ? 'switch' : 'forced', keys: switchKeys({ row, slot, fromTurn }) }
}
