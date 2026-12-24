// The menus of live play in Emerald (#193): the CHOOSEs of the stream's parts in order, so menu n of
// the game is the n-th CHOOSE. The last one stands while its request is the open one and the player
// has not answered in it; the page closes any other one as soon as it opens, and its pick goes
// nowhere. `pickedIn` turns how the player ended a standing menu into Showdown's answer, or into the
// line Emerald prints before the menu opens again. The player (emerald-play.ts) decides when.
import type { Protocol } from '@pkmn/protocol'
import { Dex } from '@pkmn/dex'

import type { LivePart, LiveStream } from '../../gen3/live'
import { type GamePick, livePick } from '../../gen3/live-pick'
import type { Instruction } from '../../gen3/stream/instructions'
import { answerTo } from '../../live/answer'
import type { BattleScript } from '../../script/events'
import { SAID } from '../practice/live-said'
import type { LiveMirror } from '../wasm/live-channel'
import { BAG_LINE, RUN_LINE } from './emerald-words'

/** One CHOOSE of the stream. */
export interface Menu {
  readonly choose: Extract<Instruction, { op: 'choose' }>
  request: Protocol.Request
  /** The player answered in it, or the page asked to close it. */
  spent: boolean
}

export class EmeraldMenus {
  private readonly menus: Menu[] = []
  /** The last menu the page saw open, and the last one it asked to close. */
  private seen = 0
  private closing = 0

  /** The number of the last menu, 0 before the first. */
  get count(): number {
    return this.menus.length
  }

  add(choose: Menu['choose'], request: Protocol.Request): void {
    this.menus.push({ choose, request, spent: false })
  }

  /** Lets the last menu serve `request` as well, while the player has not answered in it. */
  renew(request: Protocol.Request): boolean {
    const last = this.menus.at(-1)
    if (last?.spent !== false) return false
    last.request = request
    return true
  }

  /** Menu `number` while the player may answer in it: the last one, its request `rqid` the open
   * one. */
  standing(number: number, rqid: number | undefined): Menu | undefined {
    const menu = this.menus[number - 1]
    if (number !== this.menus.length || menu?.spent !== false) return undefined
    return menu.request.rqid === rqid ? menu : undefined
  }

  /** Whether the page sees menu `number` open for the first time. */
  firstSight(number: number): boolean {
    if (this.seen === number) return false
    this.seen = number
    return true
  }

  /** Writes the close word for a menu, once. */
  close(game: { close(menu: number): void }, number: number): void {
    if (this.closing === number) return
    this.closing = number
    const menu = this.menus[number - 1]
    if (menu !== undefined) menu.spent = true
    game.close(number)
  }
}

/** Whether `part` adds nothing but a CHOOSE equal to the last one. */
export const asksTheSame = ({ whole }: LiveStream, next: LivePart): boolean =>
  next.stream.whole.length === whole.length + 1 &&
  JSON.stringify(next.stream.whole.at(-1)) === JSON.stringify(whole.at(-1))

/** What a menu's end asks of the page: a choice for the Showdown tab, or the menu once more, after
 * `line` when there is one to print. */
type Picked = { readonly choice: string } | { readonly line: string | undefined }

function choiceOf(
  { request, choose }: Menu,
  pick: GamePick,
  tera: boolean,
  near: BattleScript['teams']['near'],
): Picked {
  const species = near.map(({ species }) => Dex.species.get(species).baseSpecies)
  const asked = livePick(request, pick, { species, order: choose.order })
  const answer = answerTo(request, { ...asked, tera })
  return 'reason' in answer ? { line: SAID.reasons[answer.reason] } : { choice: answer.choice }
}

/** How the player ended `menu`, by the live block; `near` is the near team of the battle. */
export function pickedIn(
  menu: Menu,
  { end, slot, tera }: LiveMirror,
  near: BattleScript['teams']['near'],
): Picked {
  if (end === 'move') return choiceOf(menu, { kind: 'move', place: slot }, tera, near)
  if (end === 'switch') return choiceOf(menu, { kind: 'switch', slot }, false, near)
  if (end === 'bag') return { line: BAG_LINE }
  return { line: end === 'run' ? RUN_LINE : undefined }
}
