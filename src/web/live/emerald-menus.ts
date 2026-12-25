// The menus of live play in Emerald (#193): the CHOOSEs of the stream's parts in order, so menu n of
// the game is the n-th CHOOSE. The last one stands while its request is the open one and the player
// has not answered in it; the page closes any other one as soon as it opens, and its pick goes
// nowhere. Each menu holds the round it asks in, with the picks of the places before it. `stepAfter`
// turns how the player ended a standing menu into Showdown's answer, or into the next menu with the
// line Emerald prints before it (emerald-round.ts). The player (emerald-play.ts) decides when.
import { Dex } from '@pkmn/dex'

import type { LivePart, LiveStream } from '../../gen3/live'
import { GIMMICK_WORDS } from '../../gen3/live-gimmick'
import { type GamePick, livePick, targetOf } from '../../gen3/live-pick'
import type { Instruction } from '../../gen3/stream/instructions'
import type { PlacePick } from '../../live/answer'
import type { BattleScript } from '../../script/events'
import type { LiveMirror } from '../wasm/live-channel'
import { type MenuEnd, nextStep, type Round, type RoundStep } from './emerald-round'
import { BAG_LINE, RUN_LINE } from './emerald-words'

/** One CHOOSE of the stream. */
export interface Menu {
  readonly choose: Extract<Instruction, { op: 'choose' }>
  round: Round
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

  add(choose: Menu['choose'], round: Round): void {
    this.menus.push({ choose, round, spent: false })
  }

  /** The last menu, while the player has not answered in it and the page has not closed it. */
  get unspent(): Menu | undefined {
    const last = this.menus.at(-1)
    return last?.spent === false ? last : undefined
  }

  /** Lets the last menu serve the request of `round` as well, while the player has not answered in
   * it. */
  renew(round: Round): boolean {
    const last = this.unspent
    if (last === undefined) return false
    last.round = round
    return true
  }

  /** Menu `number` while the player may answer in it: the last one, its request `rqid` the open
   * one. */
  standing(number: number, rqid: number | undefined): Menu | undefined {
    if (number !== this.menus.length) return undefined
    const menu = this.unspent
    return menu?.round.request.rqid === rqid ? menu : undefined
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

/** The place of the side that a menu asks. */
export const placeOf = ({ position }: Menu['choose']): number => (position === 'near' ? 0 : 1)

/** The player's team as the page reads a pick from it. */
export interface NearTeam {
  /** The members in the order of Team Preview. */
  readonly near: BattleScript['teams']['near']
  /** The team index of each party slot of the game. */
  readonly brought: readonly number[]
}

/** The game's pick as Showdown's request counts it, with the target it takes there. A target that
 * Showdown does not take stays out, and the round says why the pick has no answer. */
function pickOf(
  { round: { request }, choose }: Menu,
  pick: GamePick,
  { gimmick, target }: LiveMirror,
  { near, brought }: NearTeam,
): PlacePick {
  const species = brought.map((index) => Dex.species.get(near[index]?.species ?? '').baseSpecies)
  const asked = livePick(request, pick, { species, order: choose.order })
  if (asked.kind !== 'move' || request.requestType !== 'move') return asked
  const word = gimmick ? GIMMICK_WORDS[choose.gimmick] : undefined
  const move = { slot: asked.slot, gimmick: word }
  const aimed = targetOf(request, placeOf(choose), move, target)
  return {
    ...asked,
    ...(word === undefined ? {} : { gimmick: word }),
    ...('reason' in aimed ? {} : aimed),
  }
}

/** How the player ended `menu`, by the live block. */
function endOf(menu: Menu, mirror: LiveMirror, team: NearTeam): MenuEnd {
  const { end, slot } = mirror
  if (end === 'move') return { pick: pickOf(menu, { kind: 'move', place: slot }, mirror, team) }
  if (end === 'switch') return { pick: pickOf(menu, { kind: 'switch', slot }, mirror, team) }
  if (end === 'back') return { back: true }
  if (end === 'bag') return { line: BAG_LINE }
  return { line: end === 'run' ? RUN_LINE : undefined }
}

/** What follows the end of `menu`. */
export const stepAfter = (menu: Menu, mirror: LiveMirror, team: NearTeam): RoundStep =>
  nextStep(menu.round, placeOf(menu.choose), endOf(menu, mirror, team))
