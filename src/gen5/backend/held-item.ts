// A held item as it goes (#109, #202): ServerControl_ChangeHeldItem to none, which every module
// whose sequence takes or uses up an item writes. Pure: the item's number comes in from
// build/gen5/bw2.json.
import type { PkmNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'

/** What the sequences take: the items' numbers. */
interface HeldItemScene {
  readonly numbers: { readonly pkm: Pick<PkmNumbers, 'items'> }
}

/** ITEM_NONE: what a Pokémon holds once its item is gone. HandlerAirBalloonDamageReaction
 * names it; HandlerKnockOff and ServerControl_UseHeldItem write its literal. */
export function noItem(scene: HeldItemScene): number {
  const none = scene.numbers.pkm.items.ITEM_NONE
  if (none === undefined) throw new Error('bw2.json has no ITEM_NONE')
  return none
}

/** ServerControl_ChangeHeldItem to none: SC_OP_SET_ITEM, and for an item used up
 * SC_OP_CONSUME_ITEM with the item it held. */
export function itemGone(scene: HeldItemScene, monId: number, consumed?: number): ServerCommand[] {
  const set = { command: 'SC_OP_SET_ITEM', args: [monId, noItem(scene)] }
  return consumed === undefined
    ? [set]
    : [set, { command: 'SC_OP_CONSUME_ITEM', args: [monId, consumed] }]
}
