// What Emerald's page says about a menu that cannot show a request as Showdown asks it (#230): a
// recharge turn, whose one entry names no move, and more moves than the game's four places. The
// names come from the request.
import type { Protocol } from '@pkmn/protocol'

import { CHOOSE } from '../../gen3/stream/format'
import { moreMovesLine, rechargeLine } from './emerald-words'

interface MenuLines {
  /** Emerald prints it before the menu opens. */
  readonly before?: string
  /** The status line while the menu is open. */
  readonly open?: string
}

export function menuLines(request: Protocol.Request): MenuLines {
  if (request.requestType !== 'move') return {}
  const moves = request.active[0]?.moves ?? []
  const name = request.side.pokemon[0]?.name ?? ''
  if (moves[0]?.id === 'recharge') return { before: rechargeLine(name) }
  if (moves.length <= CHOOSE.moveCount) return {}
  return { open: moreMovesLine(name, CHOOSE.moveCount, moves.length) }
}
