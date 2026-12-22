// The Eject Button (#225). As a hit's holder stays up, HandlerEjectButtonReaction has the server
// use the item: SC_USE_HELD_ITEM and HandlerEjectButtonUse's line at the item's end. The handler's
// BattleHandler_Switch then takes the holder out with no recall line, the item goes, and
// ServerControl_MidTurnSwitchIn sends the next one in. The recall, the clears and the item's end
// are written at the switch-in: Natural Cure's silent line stands between the item and the switch,
// so a live build that recalled at the item's end would change a block that had played. Pure:
// every number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { InPlace } from './battle-state.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { type EffectScene, message } from './effect-scene.ts'
import { itemGone } from './held-item.ts'
import { effectId, gen5Item } from './names.ts'
import type { EventOf } from './rules.ts'
import { refKey } from './slots.ts'
import {
  type Leaving,
  sendInCommands,
  SHOW_LINE,
  type SwitchIn,
  type SwitchScene,
  switchOutCore,
} from './switch-out.ts'

/** The items whose holder a hit switches out by HandlerEjectButtonUse, by @pkmn's Gen 5 item ID. */
export const EJECT_ITEMS: ReadonlySet<string> = new Set(['ejectbutton'])

/** Whether `event` is the end of an item of EJECT_ITEMS that its holder used: no move or ability
 * took it. */
export const isEjectUse = (event: ScriptEvent): event is EventOf<'itemEnd'> =>
  event.kind === 'itemEnd' &&
  event.cause === undefined &&
  EJECT_ITEMS.has(effectId('item', event.item) ?? '')

/** ServerControl_UseHeldItem's SC_USE_HELD_ITEM and the handler's line with the holder. */
export const ejectUse = (scene: EffectScene, who: InPlace): ServerCommand[] => [
  { command: 'SC_USE_HELD_ITEM', args: [who.monId] },
  message(scene, LINES.ejectButton, [who.monId]),
]

/** The end of the item whose use takes out the Pokémon that leaves by `next`, the switch-in at
 * `at`: a switch with no cause, whose Pokémon used such an item and has not come or gone since. */
function ejection(events: readonly ScriptEvent[], at: number, next: SwitchIn) {
  if (next.replaces === undefined || next.cause !== undefined || next.dragged) return undefined
  const key = refKey(next.replaces)
  const last = events.slice(0, at).findLast((event) => {
    if (isEjectUse(event)) return refKey(event.who) === key
    if (event.kind !== 'switchIn') return false
    return refKey(event.who) === key || (!!event.replaces && refKey(event.replaces) === key)
  })
  return last !== undefined && isEjectUse(last) ? last : undefined
}

/** The commands of a switch-in that an Eject Button makes, or undefined for any other:
 * ServerControl_SwitchOut with no recall line, the holder's item to none as used up, then the
 * send-in with its line. */
export function ejectedCommands(
  scene: SwitchScene,
  event: SwitchIn,
  sent: Leaving,
): ServerCommand[] | undefined {
  const used = ejection(scene.events, scene.at, event)
  if (used === undefined) return undefined
  return [
    ...switchOutCore(scene, sent.out, scene.numbers.flow.switchEffects.switchOut),
    ...itemGone(scene, sent.out.monId, gen5Item(used.item)),
    ...sendInCommands(scene, event, sent, SHOW_LINE),
  ]
}
