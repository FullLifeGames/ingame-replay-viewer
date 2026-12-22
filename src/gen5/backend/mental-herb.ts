// The Mental Herb that ends a condition of ours (#226): HandlerMentalHerbUse cures the conditions
// that GetMentalHerbCondition names (btl_tables.c) through BattleHandler_CureCondition, between
// ServerControl_UseHeldItem and the loss of the herb. The log writes the herb's use, then each
// condition's end, so the first end after the use takes the herb away. The sequences of the ends
// stand in conditions.ts and bars.ts. Pure: every number of the game comes in from
// build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { EffectScene } from './effect-scene.ts'
import { itemGone } from './held-item.ts'
import { sameRef } from './hits.ts'
import { effectId, gen5Item } from './names.ts'
import type { EventOf } from './rules.ts'

/** The herb, by @pkmn's Gen 5 item ID. */
const MENTAL_HERB = 'mentalherb'

/** The conditions it cures here, by the ID of @pkmn's Gen 5 move that brings each. */
const CURED: ReadonlySet<string | undefined> = new Set([
  'taunt',
  'encore',
  'torment',
  'disable',
  'healblock',
])

/** Whether `end` is the end of a condition that a Mental Herb cures here, of the Pokémon whose herb
 * `item` is. */
function isHerbCure(item: ScriptEvent | undefined, end: ScriptEvent | undefined): boolean {
  if (item?.kind !== 'itemEnd' || end?.kind !== 'effectEnd') return false
  if (effectId('item', item.item) !== MENTAL_HERB || item.cause !== undefined) return false
  return CURED.has(effectId('move', end.effect.name)) && sameRef(item.who, end.who)
}

/** ServerControl_UseHeldItem for the Mental Herb whose cure the next line is. */
export function herbUsed(scene: EffectScene, event: EventOf<'itemEnd'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined || !isHerbCure(event, scene.events[scene.at + 1])) return undefined
  return [{ command: 'SC_USE_HELD_ITEM', args: [who.monId] }]
}

/** The loss of the herb that `end` of the Pokémon `monId` uses up; nothing for any other end. */
export function herbGone(
  scene: EffectScene,
  end: EventOf<'effectEnd'>,
  monId: number,
): ServerCommand[] {
  const item = scene.events[scene.at - 1]
  if (item?.kind !== 'itemEnd' || !isHerbCure(item, end)) return []
  return itemGone(scene, monId, gen5Item(item.item))
}
