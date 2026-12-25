// What Emerald's page says about a menu that needs a line of its own: the list for reviving that
// Revival Blessing opens (#231), and a menu that cannot show a request as Showdown asks it (#230),
// which is a recharge turn, whose one entry names no move, or more moves than the game's four
// places. In a double the line names the Pokémon that is asked, since both menus look alike (#251).
// The names come from the request. Until Emerald's menu offers Mega Evolution, Z-Moves and Ultra
// Burst (#252), the line also sends the player to Showdown's own buttons for them.
import type { Protocol } from '@pkmn/protocol'

import type { ChooseOperands } from '../../gen3/stream/choose'
import { CHOOSE } from '../../gen3/stream/format'
import { asksRevival } from '../../live/revival'
import { placesOf } from '../../live/answer'
import { askLine, EMERALD, moreMovesLine, OWN_BUTTONS, rechargeLine } from './emerald-words'

interface MenuLines {
  /** Emerald prints it before the menu opens. */
  readonly before?: string
  /** The status line while the menu is open. */
  readonly open?: string
}

const nameAt = (request: Protocol.Request, place: number): string =>
  request.side?.pokemon[place]?.name ?? ''

/** Who a double's menu asks, and that B goes back; nothing in a single, which has one menu. */
function askedLine(request: Protocol.Request, place: number, back: boolean): MenuLines {
  if (placesOf(request) < 2) return {}
  const forced = request.requestType === 'switch'
  const first = back ? { first: nameAt(request, 0) } : {}
  return { open: askLine(nameAt(request, place), { forced, ...first }) }
}

/** The line for what `active` offers beside its moves and Emerald cannot pick. A request offers one
 * of these at a time, but for Mix and Mega's Ultra Burst beside a Z-Move. */
function ownButtonsLine(active: Protocol.Request.ActivePokemon | null | undefined) {
  if (active?.canUltraBurst) return OWN_BUTTONS.ultra
  if (active?.canMegaEvo) return OWN_BUTTONS.mega
  return active?.zMoves ? OWN_BUTTONS.zmove : undefined
}

/** The lines of the menu that asks `place` of `request`; with `back`, B in it goes back to the
 * first Pokémon. */
export function menuLines(
  request: Protocol.Request,
  place: number,
  { back }: Pick<ChooseOperands, 'back'> = { back: false },
): MenuLines {
  if (asksRevival(request)) return { open: EMERALD.revive }
  const lines = askedLine(request, place, back)
  if (request.requestType !== 'move') return lines
  const moves = request.active[place]?.moves ?? []
  const name = nameAt(request, place)
  if (moves[0]?.id === 'recharge') return { ...lines, before: rechargeLine(name) }
  if (moves.length > CHOOSE.moveCount) {
    return { open: moreMovesLine(name, CHOOSE.moveCount, moves.length) }
  }
  const offer = ownButtonsLine(request.active[place])
  if (offer === undefined) return lines
  return { ...lines, open: [lines.open, offer].filter(Boolean).join(' ') }
}
