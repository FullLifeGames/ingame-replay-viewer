// What Emerald's page says about a menu that needs a line of its own: the list for reviving that
// Revival Blessing opens (#231), and a menu that cannot show a request as Showdown asks it (#230),
// which is a recharge turn, whose one entry names no move, or more moves than the game's four
// places. In a double the line names the Pokémon that is asked, since both menus look alike (#251).
// The names come from the request. Where the request offers a Mega Evolution, a Z-Move or Ultra
// Burst that the menu does not (#252), the line sends the player to Showdown's own buttons: a
// Z-Crystal that the expansion lacks, and the second kind of a place in Mix and Mega.
import type { Protocol } from '@pkmn/protocol'

import type { ChooseOperands } from '../../gen3/stream/choose'
import { CHOOSE } from '../../gen3/stream/format'
import { GIMMICK_WORDS } from '../../gen3/live-gimmick'
import { gimmickTaken, type PlacePick, placesOf } from '../../live/answer'
import { offers } from '../../live/answer-gimmick'
import { asksRevival } from '../../live/revival'
import { NEXT_HERE, PICK_HERE } from '../practice/live-said'
import {
  askLine,
  EMERALD,
  LEFT_OR_EMPTY,
  moreMovesLine,
  OWN_BUTTONS,
  rechargeLine,
} from './emerald-words'

interface MenuLines {
  /** Emerald prints it before the menu opens. */
  readonly before?: string
  /** The status line while the menu is open. */
  readonly open?: string
}

const nameAt = (request: Protocol.Request, place: number): string =>
  request.side?.pokemon[place]?.name ?? ''

/** Who a double's menu asks, and where B leads; nothing in a single, which has one menu. */
function askedLine(request: Protocol.Request, place: number, back: boolean): MenuLines {
  if (placesOf(request) < 2) return {}
  const forced = request.requestType === 'switch'
  if (back && place === 0) return { open: LEFT_OR_EMPTY }
  const first = back ? { first: nameAt(request, 0) } : {}
  return { open: askLine(nameAt(request, place), { forced, ...first }) }
}

/** The kinds that have a line, in the order of the menu's own offer. */
const BEYOND = ['ultra', 'mega', 'zmove'] as const

/** The line for a kind that the request offers at `place` and the menu, which offers `gimmick`,
 * does not. A kind that an earlier place took gets none: Showdown refuses it a second time, but in
 * Mix and Mega, which the request does not name. */
function ownButtonsLine(
  request: Protocol.Request,
  place: number,
  { gimmick, picks }: { gimmick: ChooseOperands['gimmick']; picks: readonly PlacePick[] },
) {
  const kind = BEYOND.find(
    (kind) =>
      kind !== GIMMICK_WORDS[gimmick] &&
      offers(request, place, kind) &&
      !gimmickTaken(picks, place, kind),
  )
  return kind === undefined ? undefined : OWN_BUTTONS[kind]
}

/** `lines` with `offer` behind what the status line says already. */
function withOffer(lines: MenuLines, offer: string | undefined): MenuLines {
  return offer === undefined
    ? lines
    : { ...lines, open: [lines.open, offer].filter(Boolean).join(' ') }
}

/** The lines of the menu that asks `place` of `request` beside the `picks` of the places before
 * it. With `back`, B in it goes back to the first Pokémon, and in the first one's list it leaves the
 * left place empty. */
export function menuLines(
  request: Protocol.Request,
  place: number,
  { back, gimmick }: Pick<ChooseOperands, 'back' | 'gimmick'> = { back: false, gimmick: 'none' },
  picks: readonly PlacePick[] = [],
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
  return withOffer(lines, ownButtonsLine(request, place, { gimmick, picks }))
}

/** The status line while the menu is open: its own, or where to pick, since a frame may cover
 * Showdown's buttons. */
export function openLine(...asked: Parameters<typeof menuLines>): string {
  const [request] = asked
  const here = request.requestType === 'switch' ? NEXT_HERE : PICK_HERE
  return menuLines(...asked).open ?? here
}
