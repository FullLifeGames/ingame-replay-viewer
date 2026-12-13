// What the player picked in the game's menus, as the answer Showdown expects to its request.

import type { Protocol } from '@pkmn/protocol'

/** What the player picked: a move or a team member, by its place in the request, from 0. */
export interface PlayerPick {
  readonly kind: 'move' | 'switch' | 'lead'
  readonly slot: number
  /** A move pick that also terastallizes. */
  readonly tera?: boolean
}

/** Why a pick has no answer. A word, since each game prints its own text. */
type Reason =
  | 'absent'
  | 'active'
  | 'disabled'
  | 'double'
  | 'fainted'
  /** The request lists fewer moves than the Pokémon knows, as during Outrage. */
  | 'locked'
  /** The request asks for another kind of pick. */
  | 'other'
  /** The pick terastallizes and the request offers no Tera. */
  | 'tera'
  | 'trapped'
  /** The other player decides. */
  | 'wait'

type RequestOf<T> = Extract<Protocol.Request, { requestType: T }>

function moveReason(
  { active, side }: RequestOf<'move'>,
  { slot, tera }: PlayerPick,
): Reason | undefined {
  if (tera === true && active[0]?.canTerastallize === undefined) return 'tera'
  const move = active[0]?.moves[slot]
  if (move === undefined) {
    return side.pokemon[0]?.moves[slot] === undefined ? 'absent' : 'locked'
  }
  return 'disabled' in move && move.disabled ? 'disabled' : undefined
}

function switchReason(
  { side }: RequestOf<'move' | 'switch'>,
  slot: number,
  trapped = false,
): Reason | undefined {
  const member = side.pokemon[slot]
  if (member === undefined) return 'absent'
  if (member.active) return 'active'
  if (member.fainted) return 'fainted'
  return trapped ? 'trapped' : undefined
}

function turnReason(request: RequestOf<'move'>, pick: PlayerPick): Reason | undefined {
  const { kind, slot } = pick
  if (request.active.length > 1) return 'double'
  if (kind === 'move') return moveReason(request, pick)
  return kind === 'switch' ? switchReason(request, slot, request.active[0]?.trapped) : 'other'
}

function forcedReason(request: RequestOf<'switch'>, pick: PlayerPick): Reason | undefined {
  if (request.forceSwitch.length > 1) return 'double'
  return pick.kind === 'switch' ? switchReason(request, pick.slot) : 'other'
}

function leadReason({ side }: RequestOf<'team'>, { kind, slot }: PlayerPick): Reason | undefined {
  if (kind !== 'lead') return 'other'
  return side.pokemon[slot] === undefined ? 'absent' : undefined
}

function reasonOf(request: Protocol.Request, pick: PlayerPick): Reason | undefined {
  switch (request.requestType) {
    case 'move':
      return turnReason(request, pick)
    case 'switch':
      return forcedReason(request, pick)
    case 'team':
      return leadReason(request, pick)
    case 'wait':
      return 'wait'
  }
}

const WORDS = { move: 'move', switch: 'switch', lead: 'team' }

/**
 * The answer with its request's ID (`move 2|7`), or why there is none. It names a move by its place:
 * `Protocol.parseRequest` writes Hidden Power's ID with the type, which Showdown does not take. The
 * request for Team Preview does not say whether the battle is a double, so a double's has an answer.
 */
export function answerTo(
  request: Protocol.Request,
  pick: PlayerPick,
): { choice: string } | { reason: Reason } {
  const reason = reasonOf(request, pick)
  if (reason !== undefined) return { reason }
  const place = String(pick.slot + 1)
  const tera = pick.tera === true ? ' terastallize' : ''
  return { choice: `${WORDS[pick.kind]} ${place}${tera}|${String(request.rqid)}` }
}
