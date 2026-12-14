// Trick's swap of two held items (#141). HandlerTrick, which Switcheroo shares (EventAddTrick in
// pokebw2's src/battle/handler/move_handlers.c), pushes BTL_HANDLER_SWAP_ITEM with the switch's
// line and one obtained line for each item that moves; BattleHandler_SwapItem
// (src/battle/btl_server_flow.c) puts the three through BattleHandler_SetString, a line that was
// never set up putting nothing, then runs ServerControl_ChangeHeldItem for the user and then for
// the target. The log names the swap by `-activate` with the user and `[of]` the target, then one
// line for each of the two: `-item` where an item came to it, `-enditem … [silent]` where it lost
// its item and got none, for which HandlerTrick sets up no line. Both items go with the swap's
// last line. ServerControl_ChangeHeldItem's condition flag for an item gone stays out, as in
// items.ts (D8), and what ServerControl_CheckItemReaction sets off, such as a berry eaten at once,
// comes in the log as lines of its own. Thief's item (#162) is a swap with one line of HandlerThief's.
// The log of Gen 3 and later names it by `-enditem … [silent]` for the target, then `-item` for the
// thief; Gen 2's holds the second alone. Pure: every number of the game comes in from
// build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { type EffectScene, message, type Sequences } from './effect-scene.ts'
import { noItem } from './held-item.ts'
import { sameRef } from './hits.ts'
import { causeId, effectId, gen5Item } from './names.ts'
import type { EventOf } from './rules.ts'

/** The moves whose handler is HandlerTrick (EventAddTrick), by @pkmn's Gen 5 move ID. */
export const SWAP_MOVES: ReadonlySet<string> = new Set(['trick', 'switcheroo'])

/** A line of a swap: an item that came, or a silent end. */
type SwapLine = EventOf<'item'> | EventOf<'itemEnd'>

/** A swap's activation, `-activate` by a move of SWAP_MOVES. */
const isActivation = (event: ScriptEvent | undefined): event is EventOf<'effectActivate'> =>
  event?.kind === 'effectActivate' &&
  event.effect.kind === 'move' &&
  SWAP_MOVES.has(effectId('move', event.effect.name) ?? '')

/** Whether `event` is a line of an item that moved, `[from]` one of `moves`. */
function movedBy(moves: ReadonlySet<string>, event: ScriptEvent | undefined): event is SwapLine {
  const line = event?.kind === 'item' || (event?.kind === 'itemEnd' && event.silent === true)
  return line && moves.has(causeId('move', event.cause) ?? '')
}

/** A swap's line, `[from]` a move of SWAP_MOVES. */
const isSwapLine = (event: ScriptEvent | undefined): event is SwapLine => movedBy(SWAP_MOVES, event)

/** The swap of the event at `scene.index`: the activation before its lines, and its lines up to
 * that event; undefined where no activation opens them. */
function swapOf({ action, index }: EffectScene) {
  let first = index
  while (isSwapLine(action[first - 1])) first -= 1
  const activation = action[first - 1]
  if (!isActivation(activation)) return undefined
  return { activation, lines: action.slice(first, index + 1).filter(isSwapLine) }
}

const inPlaceOf = (scene: EffectScene, ref: PokemonRef | undefined) =>
  ref && scene.state.inPlace(ref)

/** An item's number, or undefined for an item Gen 5 lacks (#139, D6). */
const itemOf = (name: string) => (effectId('item', name) === undefined ? undefined : gen5Item(name))

/** ServerControl_ChangeHeldItem for one of the two: SC_OP_SET_ITEM with the item its line names,
 * or none after a silent end; undefined where its line or its place is missing. */
function itemSet(scene: EffectScene, lines: SwapLine[], ref: PokemonRef | undefined) {
  const line = ref && lines.find(({ who }) => sameRef(who, ref))
  const mon = ref && scene.state.inPlace(ref)
  if (line === undefined || mon === undefined) return undefined
  const item = line.kind === 'item' ? itemOf(line.item) : noItem(scene)
  return item === undefined ? undefined : { command: 'SC_OP_SET_ITEM', args: [mon.monId, item] }
}

/** The swap's items, the user's first; undefined where one of them cannot be set. */
function itemsSet(
  scene: EffectScene,
  { activation, lines }: NonNullable<ReturnType<typeof swapOf>>,
) {
  const sets = [itemSet(scene, lines, activation.who), itemSet(scene, lines, activation.source)]
  return sets.every((one) => one !== undefined) ? sets : undefined
}

/** HandlerTrick's first string: the switch's line with the user, at the activation. */
function switched(scene: EffectScene, event: EventOf<'effectActivate'>) {
  const user = isActivation(event) && event.who && scene.state.inPlace(event.who)
  return user ? [message(scene, LINES.trickSwitched, [user.monId])] : undefined
}

/** A swap's line: the obtained line with the Pokémon and its new item (HandlerTrick's second or
 * third string), nothing for a silent end; after the swap's last line both items. */
function swapLine(scene: EffectScene, event: SwapLine): ServerCommand[] | undefined {
  const swap = isSwapLine(event) ? swapOf(scene) : undefined
  const who = scene.state.inPlace(event.who)
  const item = event.kind === 'item' ? itemOf(event.item) : noItem(scene)
  if (swap === undefined || who === undefined || item === undefined) return undefined
  const obtained =
    event.kind === 'item' ? [message(scene, LINES.itemObtained, [who.monId, item])] : []
  if (isSwapLine(scene.action[scene.index + 1])) return obtained
  const items = itemsSet(scene, swap)
  return items && [...obtained, ...items]
}

/** The moves whose handler is HandlerThief (EventAddThief), by @pkmn's Gen 5 move ID. */
export const THIEVES: ReadonlySet<string> = new Set(['thief', 'covet'])

/** Whether `event` is a line of a theft: the target's item gone, or the thief's item. */
const isTheft = (event: ScriptEvent | undefined): event is SwapLine => movedBy(THIEVES, event)

/** Whether `action` holds a theft, for which HandlerThief sets a look of its own (moves.ts). */
export const steals = (action: readonly ScriptEvent[]): boolean =>
  action.some((event) => event.kind === 'item' && isTheft(event))

/** A theft's line: HandlerThief's string with the thief, the target and the item at its first line,
 * and both items, the thief's first (BattleHandler_SwapItem), at the thief's. */
function theft(scene: EffectScene, event: SwapLine): ServerCommand[] | undefined {
  if (!isTheft(event)) return undefined
  const gets = event.kind === 'item'
  const [own, other] = [scene.state.inPlace(event.who), inPlaceOf(scene, event.source)]
  const item = itemOf(event.item)
  if (own === undefined || other === undefined || item === undefined) return undefined
  const [thief, target] = gets ? [own.monId, other.monId] : [other.monId, own.monId]
  const said = [message(scene, LINES.stolen, [thief, target, item])]
  if (!gets) return said
  return [
    ...(isTheft(scene.action[scene.index - 1]) ? [] : said),
    { command: 'SC_OP_SET_ITEM', args: [thief, item] },
    { command: 'SC_OP_SET_ITEM', args: [target, noItem(scene)] },
  ]
}

/** Trick's swap and Thief's by the kind of event they write. */
export const SWAP_SEQUENCES = {
  effectActivate: switched,
  item: (scene, event) => swapLine(scene, event) ?? theft(scene, event),
  itemEnd: (scene, event) => swapLine(scene, event) ?? theft(scene, event),
} as const satisfies Sequences
