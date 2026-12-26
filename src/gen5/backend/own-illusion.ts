// The player's own Zoroark in a live battle (#199). Its log comes by the real names (true-log.ts),
// and the party holds it with Illusion, so the game disguises it itself at each send-in
// (SC_OP_SETUP_ILLUSION, switch-out.ts). UpdatePartyIllusionDisguises in pokebw2's
// src/battle/btl_main.c picks the last able member before the swap, Showdown after it: where
// Zoroark itself is the last one, Showdown shows the Pokémon it came in for, and the game Zoroark.
// Such a send-in gets a row. The end of a disguise that the game holds plays as CommonIllusionBreak
// puts it (ability_handlers.c); one it does not hold gets a row for each line. A replay and the far
// side hold no Illusion (ruled-set.ts) and never come here. Pure: every number of the game comes in
// from build/gen5/bw2.json.
import { sendInSwap } from '../../live/party.ts'
import type { Member } from '../../live/truth.ts'
import { disguiseOverDetail, ownDisguiseDetail } from '../../script/details.ts'
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import { placeOf } from '../../script/places.ts'
import type { TextNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { BattleState } from './battle-state.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { disguiseFallback, type Gen5Fallback } from './fallbacks.ts'
import { lineId } from './lines.ts'
import type { EventOf, Outcome } from './rules.ts'
import { ILLUSION } from './ruled-set.ts'

/** What the log says of the player's own Zoroark: the near party's members by their slot at the
 * start, and by the line of a send-in the name Showdown shows there. */
export interface OwnSide {
  readonly members: readonly Member[]
  readonly poses: ReadonlyMap<number, string>
}

/** The outcomes of the lines that end a disguise, the rows of what the game shows another way,
 * and the lines the game shows as the log has them: the send-ins it disguises (`shown`) and the
 * ends of a disguise it holds (`ended`). */
interface OwnIllusion {
  readonly illusions: Map<number, Outcome>
  readonly rows: Gen5Fallback[]
  readonly shown: number[]
  readonly ended: number[]
}

/** The near party while the events go by: the team indexes in the game's order, the ones that
 * fainted, and the places whose Pokémon stands disguised in the game. */
interface Walk {
  order: readonly number[]
  readonly down: Set<number>
  readonly disguised: Set<number>
  /** The near member with the team index `index`. */
  readonly memberOf: (index: number | undefined) => Member | undefined
}

/** The member the game shows the one in party slot `slot` as: the last able one, where that stands
 * behind it. */
function disguiseOf({ order, down, memberOf }: Walk, slot: number): Member | undefined {
  const last = order.findLastIndex((index) => !down.has(index))
  return slot < last ? memberOf(order[last]) : undefined
}

/** Whether the game shows `member`, under `disguise` if any, as Showdown does with `posed`, the
 * name it poses by. A Zoroark can have that name itself: undisguised in the game it differs all
 * the same. */
const looksAlike = (member: Member, disguise: Member | undefined, posed: string | undefined) =>
  disguise === undefined ? posed === undefined : (posed ?? member.name) === disguise.name

/** Follows a send-in of the near side, with its row where the game shows another name than the
 * log. */
function sendIn(walk: Walk, event: EventOf<'switchIn'>, { poses }: OwnSide): Gen5Fallback[] {
  const { who } = event
  const place = placeOf(who)
  const slot = walk.order.indexOf(who.index)
  const member = walk.memberOf(who.index)
  const disguise = member?.poses === true ? disguiseOf(walk, slot) : undefined
  walk.order = sendInSwap(walk.order, place, slot)
  walk.disguised.delete(place)
  if (disguise !== undefined) walk.disguised.add(place)
  if (member === undefined) return []
  const posed = poses.get(event.line)
  const shown = posed ?? member.name
  if (looksAlike(member, disguise, posed)) return []
  return [disguiseFallback(event, ownDisguiseDetail(member.name, disguise?.name, shown))]
}

/** Whether `event` names the end of Illusion's disguise (`|-end|…|Illusion`). */
const isEndLine = (event: ScriptEvent | undefined): event is EventOf<'effectEnd'> =>
  event?.kind === 'effectEnd' && event.effect.name === ILLUSION

/** Follows the end of a disguise of the near Zoroark, its `lines` the `|replace|` line and the
 * `|-end|` line after it: they play where the game holds the disguise, else each has a row. */
function breakOff(walk: Walk, found: OwnIllusion, lines: readonly ScriptEvent[], place: number) {
  const held = walk.disguised.delete(place)
  const name = walk.memberOf(walk.order[place])?.name ?? ''
  for (const event of lines) {
    found.illusions.set(event.line, { as: held ? 'illusion' : 'listed' })
    if (held) found.ended.push(event.line)
    else found.rows.push(disguiseFallback(event, disguiseOverDetail(name)))
  }
}

/** `sendIn`'s rows into `found`, and the line itself where the game disguises as the log says. */
function sendInOf(walk: Walk, found: OwnIllusion, event: EventOf<'switchIn'>, own: OwnSide) {
  const rows = sendIn(walk, event, own)
  found.rows.push(...rows)
  if (rows.length === 0 && walk.disguised.has(placeOf(event.who))) found.shown.push(event.line)
}

/** What becomes of the player's own Zoroark in `script`, whose near party starts in `order`. */
export function ownIllusion(
  { events }: Pick<BattleScript, 'events'>,
  order: readonly number[],
  own: OwnSide,
): OwnIllusion {
  const found: OwnIllusion = { illusions: new Map(), rows: [], shown: [], ended: [] }
  const memberOf = (index = -1) => own.members[order.indexOf(index)]
  const walk: Walk = { order, down: new Set(), disguised: new Set(), memberOf }
  events.forEach((event, at) => {
    if (!('who' in event) || event.who.side !== 'near') return
    if (event.kind === 'switchIn') sendInOf(walk, found, event, own)
    if (event.kind === 'faint') walk.down.add(event.who.index)
    // In a log by the real names the one whose disguise ends stands there already.
    if (event.kind !== 'replace' || event.replaces.index !== event.who.index) return
    const end = events[at + 1]
    breakOff(walk, found, isEndLine(end) ? [event, end] : [event], placeOf(event.who))
  })
  return found
}

/** What a line at the end of a disguise of the player's own Zoroark writes: SC_ILLUSION_BREAK for
 * the `|replace|` line, and the game's line of CommonIllusionBreak for the `|-end|` line. */
export function illusionOver(
  scene: {
    readonly state: Pick<BattleState, 'placed'>
    readonly numbers: { readonly text: TextNumbers }
  },
  event: ScriptEvent,
): ServerCommand[] {
  if (!('who' in event)) return []
  const { monId } = scene.state.placed(event.who, event.line)
  if (event.kind === 'replace') return [{ command: 'SC_ILLUSION_BREAK', args: [monId] }]
  const message = lineId(scene.numbers.text, GEN5_EFFECT_LINES.illusionOver)
  return [{ command: 'SC_MSG_SET', message, args: [monId] }]
}
