// One round of live play in Black 2 (#177): when the battle is ready, which of the player's menus a
// request opens, what the player's pick in that menu answers, and the front's PP before a turn's
// menu. The game's party order is the request's (D10): both swap the incoming Pokémon to the front,
// so the page follows each send-in of the player's side from the start's order and checks the
// pick's slot against the request by base species. Pure: no Node, no DOM.
import type { Protocol } from '@pkmn/protocol'

import { answerTo, type PlayerPick } from '../live/answer.ts'
import type { LiveBattle } from '../live/battle.ts'
import { followOrder } from '../live/party.ts'
import type { BattleScript } from '../script/events.ts'
import { LiveStopError } from './backend/live-refusal.ts'
import { type LiveStart, partiesAt } from './backend/live-replay.ts'
import { baseSpecie, gen5, nameOfNumber } from './backend/names.ts'
import { FRONT_SLOT } from './backend/party-state.ts'
import { type Menu, type MenuPick, setPp } from './menu.ts'
import type { ServerCommand } from './server-cmd.ts'

/** Why a pick has no answer: `answerTo`'s reasons, and `none` for a game's answer that sent
 * nobody. */
export type LiveReason =
  Extract<ReturnType<typeof answerTo>, { reason: unknown }>['reason'] | 'none'

/** Whether the page can fix the battle's start: the log reached turn 1, the player is known and
 * the open request asks for a move. */
export function liveReady({ log, player, request }: LiveBattle): boolean {
  return player !== undefined && request?.requestType === 'move' && log.includes('|turn|1\n')
}

/** The menu a request opens: a turn's menu for a move, the party list after a faint when the
 * front fainted, else the party list in the middle of a turn; none while the player waits. */
export function menuOf(request: Protocol.Request): Menu | undefined {
  if (request.requestType === 'move') return 'turn'
  if (request.requestType !== 'switch') return undefined
  return request.side.pokemon[FRONT_SLOT]?.fainted === true ? 'fainted' : 'midTurn'
}

/** The player's party in the game's order now: each member's base species and the slot it held
 * at the start, after every send-in of the player's side in `script`, the true log's
 * (../live/true-log.ts). */
export function nearParty(
  script: BattleScript,
  start: Pick<LiveStart, 'parties' | 'members'>,
): { species: string[]; slots: number[] } {
  const first = partiesAt(script, start).order.near
  const order = followOrder(first, script.events, 'near')
  const species = order.map((index) => baseSpecie(script.teams.near[index]?.species ?? '').name)
  return { species, slots: order.map((index) => first.indexOf(index)) }
}

/** A move's number in Gen 5 from a request's ID: Showdown adds the type to Hidden Power's ID and
 * the power to Return's, Frustration's and the active list's Hidden Power. */
export const moveNum = (id: string): number | undefined =>
  (gen5.moves.get(id) ?? gen5.moves.get(id.replace(/\d+$/, '')))?.num

/** Whether `request` lists one move alone at the player's `place` that the Pokémon there does not
 * know: "recharge" after Hyper Beam and its like, Struggle, or a move another one called. Black 2's
 * menu cannot show it, so any move picked there stands for it (#199). */
export function foreignMove(request: Protocol.MoveRequest, place: number): boolean {
  const shown = request.active[place]?.moves ?? []
  const known = (request.side.pokemon[place]?.moves ?? []).map(moveNum)
  return shown.length === 1 && !known.includes(moveNum(shown[0]?.id ?? ''))
}

function movePick(request: Protocol.Request, move: number): PlayerPick | { reason: LiveReason } {
  if (request.requestType !== 'move') return { reason: 'other' }
  if (foreignMove(request, FRONT_SLOT)) return { kind: 'move', slot: 0 }
  const shown = request.active[0]?.moves ?? []
  const slot = shown.findIndex(({ id }) => moveNum(id) === move)
  if (slot !== -1) return { kind: 'move', slot }
  const known = request.side.pokemon[FRONT_SLOT]?.moves ?? []
  if (known.some((id) => moveNum(id) === move)) return { reason: 'locked' }
  const name = nameOfNumber('move', move) ?? 'a move'
  const stop = { kind: 'move', move: name } as const
  throw new LiveStopError(`the game picked ${name}, which Showdown's front does not know`, stop)
}

function switchPick(request: Protocol.Request, slot: number, held: readonly string[]) {
  const member = request.side?.pokemon[slot]
  const holds = held[slot]
  if (member !== undefined && holds !== undefined) {
    const asked = baseSpecie(member.speciesForme).name
    if (asked !== holds) {
      const stop = { kind: 'slot', slot: slot + 1, game: holds, showdown: asked } as const
      const at = String(slot + 1)
      throw new LiveStopError(`the game holds ${holds} at slot ${at}, Showdown ${asked}`, stop)
    }
  }
  return { kind: 'switch', slot } as const
}

/** The player's pick in the game's menu as a pick of the request, or why it has none. `held` is
 * the player's party in the game's order by base species (`nearParty`). Throws by name on a move
 * the front does not know and on a slot whose Pokémon differs from the request's. */
export function pickOf(
  request: Protocol.Request,
  pick: MenuPick,
  held: readonly string[],
): PlayerPick | { reason: LiveReason } {
  if (pick.kind === 'none') return { reason: 'none' }
  if (pick.kind === 'other') return { reason: 'other' }
  if (pick.kind === 'move') return movePick(request, pick.move)
  return switchPick(request, pick.slot, held)
}

/** The answer Showdown takes for the player's pick, or why there is none. */
export function liveAnswer(
  request: Protocol.Request,
  pick: MenuPick,
  held: readonly string[],
): { choice: string } | { reason: LiveReason } {
  const asked = pickOf(request, pick, held)
  return 'reason' in asked ? asked : answerTo(request, asked)
}

/** The commands that set the front's PP to the request's, a list per move, each move by its place
 * in the front's own list, which the game holds in the same order. A move with no PP in the list,
 * as a locked one, keeps what it holds. */
export function ppCommands(request: Protocol.Request, monId: number): ServerCommand[][] {
  if (request.requestType !== 'move') return []
  const known = (request.side.pokemon[FRONT_SLOT]?.moves ?? []).map(moveNum)
  return (request.active[0]?.moves ?? []).flatMap((shown) => {
    if (!('maxpp' in shown)) return []
    const move = known.indexOf(moveNum(shown.id))
    return move === -1 ? [] : [setPp({ monId, move }, shown)]
  })
}
