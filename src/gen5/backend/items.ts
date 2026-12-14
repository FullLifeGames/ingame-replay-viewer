// The server's sequences of a held item (#109, lane plan D12; #141): the items that restore HP at a
// pinch (#202), a Custap Berry eaten, Life Orb's recoil, Rocky Helmet's hit, Black Sludge's heal,
// an Air Balloon's line as its holder comes in and its pop, the item Knock Off takes, and a Red
// Card held up (#159), each in the order pokebw2's src/battle/btl_server_flow.c and
// src/battle/handler/item_handlers.c put it into the queue. Leftovers stays with hits.ts. A berry
// eaten is two lines in the log: the `[eat]` line writes SC_USE_HELD_ITEM, which
// ServerControl_UseHeldItem reserves before the handler runs, and the heal or the `[consumed]` line
// after it writes the handler's commands and the item's change. ServerControl_ChangeHeldItem also
// sets a condition flag (scPut_SetContFlag) as an item goes, and a turn flag
// (ServerDisplay_SetTurnFlag) as one is consumed; the client's view never reads either, so the
// sequences leave both out (D8). Pure: every number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { InPlace } from './battle-state.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { GEN5_STAGE } from './effect-names.ts'
import {
  battleConstant,
  type EffectScene,
  message,
  recoverHp,
  type Sequences,
  simpleHp,
} from './effect-scene.ts'
import { itemGone } from './held-item.ts'
import { sameRef } from './hits.ts'
import type { Gen5Line } from './lines.ts'
import { causeId, effectId, gen5Item } from './names.ts'
import type { EventOf } from './rules.ts'
import { raiseOps } from './stats.ts'

/** The berries that raise a stat through CommonStatBoostBerry, by @pkmn's Gen 5 item ID. */
const STAT_BERRIES: readonly string[] = ['salacberry', 'liechiberry', 'petayaberry']

/** The items that restore HP at a pinch, each with its handler's line (HandlerSitrusBerryUse,
 * HandlerOranBerryUse and CommonPinchBerry, #202), by @pkmn's Gen 5 item ID. */
const HP_ITEMS: Readonly<Partial<Record<string, Gen5Line>>> = {
  sitrusberry: LINES.sitrusBerry,
  oranberry: LINES.oranBerry,
  berryjuice: LINES.oranBerry,
  figyberry: LINES.pinchBerry,
  wikiberry: LINES.pinchBerry,
  magoberry: LINES.pinchBerry,
  aguavberry: LINES.pinchBerry,
  iapapaberry: LINES.pinchBerry,
}

/** The berries that cure a status through CommonUseForStatus (status.ts), by @pkmn's Gen 5 item
 * ID. */
export const STATUS_BERRIES: ReadonlySet<string> = new Set([
  'lumberry',
  'cheriberry',
  'chestoberry',
  'pechaberry',
  'rawstberry',
  'aspearberry',
])

/** The berries whose use has a sequence here or in status.ts, Berry Juice with them, by @pkmn's
 * Gen 5 item ID. */
export const BERRIES: ReadonlySet<string> = new Set([
  ...Object.keys(HP_ITEMS),
  'custapberry',
  ...STATUS_BERRIES,
  ...STAT_BERRIES,
])

/** Whether `event` is the line of an item that its holder eats, or of a Berry Juice it drinks,
 * which the log writes with no `[eat]`. */
const isEaten = (event: EventOf<'itemEnd'>): boolean =>
  event.eaten === true ||
  (event.cause === undefined && effectId('item', event.item) === 'berryjuice')

/** Knock Off's user: the one the log names, or in Gen 4's log, which names none, the user of the
 * action's move (#162). */
function knockOffUser({ action, state }: EffectScene, event: EventOf<'itemEnd'>) {
  const [move] = action
  const user = event.source ?? (move?.kind === 'move' ? move.user : undefined)
  return user && state.inPlace(user)
}

/** HandlerKnockOff through BattleHandler_SetItem: the line with the attacker, the target and the
 * item, then the target's item to none. */
function knockedOff(scene: EffectScene, event: EventOf<'itemEnd'>, who: InPlace) {
  const attacker = knockOffUser(scene, event)
  const knockOff = causeId('move', event.cause) === 'knockoff'
  // An item Gen 5 lacks, such as a Gen 2 Miracle Berry, has no number for the line (#139, D6).
  const known = effectId('item', event.item) !== undefined
  if (!knockOff || !known || attacker === undefined) return undefined
  const args = [attacker.monId, who.monId, gen5Item(event.item)]
  return [message(scene, LINES.knockedOff, args), ...itemGone(scene, who.monId)]
}

/** Whether `event` is a Red Card's end. */
export const isRedCard = (event: ScriptEvent): event is EventOf<'itemEnd'> =>
  event.kind === 'itemEnd' && effectId('item', event.item) === 'redcard'

/** HandlerRedCard through BattleHandler_ConsumeItem: the held item used, the line with the holder
 * and the attacker (`[of]`), then the card used up. Its drag is the next switch-in's (switches.ts). */
function redCard(scene: EffectScene, event: EventOf<'itemEnd'>, who: InPlace) {
  const attacker = event.source && scene.state.inPlace(event.source)
  if (attacker === undefined) return undefined
  return [
    { command: 'SC_USE_HELD_ITEM', args: [who.monId] },
    message(scene, LINES.redCard, [who.monId, attacker.monId]),
    ...itemGone(scene, who.monId, gen5Item(event.item)),
  ]
}

/** Whether `event` is an Air Balloon's pop by a hit. */
export const isBalloonPop = (event: ScriptEvent): event is EventOf<'itemEnd'> =>
  event.kind === 'itemEnd' &&
  event.silent !== true &&
  event.eaten !== true &&
  event.cause === undefined &&
  effectId('item', event.item) === 'airballoon'

/** The line of the item of HP_ITEMS with the ID `id`, or undefined. */
const hpLine = (id: string | undefined) => HP_ITEMS[id ?? '']

/** Whether `event` is of an item of HP_ITEMS: its holder using it up, or the heal by it. */
export const isHpItem = (event: ScriptEvent): event is EventOf<'itemEnd' | 'heal'> =>
  event.kind === 'itemEnd'
    ? isEaten(event) && hpLine(effectId('item', event.item)) !== undefined
    : event.kind === 'heal' && hpLine(causeId('item', event.cause)) !== undefined

/** An item's end:
 * - an item of BERRIES eaten: SC_USE_HELD_ITEM, reserved by ServerControl_UseHeldItem;
 * - an Air Balloon popped (HandlerAirBalloonDamageReaction through BattleHandler_SetItem): the
 *   line, then the item to none;
 * - Knock Off's (`knockedOff`);
 * - a Red Card's (`redCard`). */
function itemEnd(scene: EffectScene, event: EventOf<'itemEnd'>): ServerCommand[] | undefined {
  const who = scene.state.inPlace(event.who)
  if (who === undefined || event.silent === true) return undefined
  const item = effectId('item', event.item) ?? ''
  if (isEaten(event)) {
    return BERRIES.has(item) ? [{ command: 'SC_USE_HELD_ITEM', args: [who.monId] }] : undefined
  }
  if (event.cause !== undefined) return knockedOff(scene, event, who)
  if (isRedCard(event)) return redCard(scene, event, who)
  if (!isBalloonPop(event)) return undefined
  return [message(scene, LINES.airBalloonPopped, [who.monId]), ...itemGone(scene, who.monId)]
}

/** The heal of an item of HP_ITEMS through BattleHandler_RecoverHP: ServerControl_RecoverHPCore's
 * effect, HP and gauge, the handler's line, then the Pokémon's own item used up; a berry that Pluck
 * or Bug Bite took leaves the eater's item as it is (#162). The confusion of a berry its eater
 * dislikes stands on the log's next line. */
function restoredHp(scene: EffectScene, event: EventOf<'heal'>, who: InPlace, line: Gen5Line) {
  const berry = gen5Item(event.cause?.name ?? '')
  return [
    ...recoverHp(scene, event.who, event.hp, who),
    message(scene, line, [who.monId, berry]),
    ...(eatenBefore(scene, event.who) ? itemGone(scene, who.monId, berry) : []),
  ]
}

/** HandlerCustapBerryUse through BattleHandler_Message: the line, then the berry used up. */
function custapBerry(scene: EffectScene, event: EventOf<'effectActivate'>) {
  const who = event.who && scene.state.inPlace(event.who)
  const custap = event.consumed === true && effectId('item', event.effect.name) === 'custapberry'
  if (who === undefined || !custap) return undefined
  const berry = gen5Item(event.effect.name)
  return [
    message(scene, LINES.custapBerry, [who.monId, berry]),
    ...itemGone(scene, who.monId, berry),
  ]
}

/** An item's damage through BattleHandler_Damage and ServerControl_SimpleDamageCore, by the item:
 * the line of HandlerLifeOrbReaction for its holder, and of HandlerRockyHelmet for the attacker.
 * Both name the Pokémon hurt. */
export const DAMAGE_LINES: Readonly<Partial<Record<string, Gen5Line>>> = {
  lifeorb: LINES.lifeOrb,
  rockyhelmet: LINES.rockyHelmet,
}

/** An item's damage (DAMAGE_LINES): HP and gauge, then the handler's line. */
function itemDamage(scene: EffectScene, event: EventOf<'damage'>) {
  const who = scene.state.inPlace(event.who)
  const line = DAMAGE_LINES[causeId('item', event.cause) ?? '']
  if (who === undefined || line === undefined) return undefined
  return [...simpleHp(scene, event.who, event.hp, who.monId), message(scene, line, [who.monId])]
}

/** HandlerBlackSludge for a Poison holder through BattleHandler_RecoverHP, with no held item
 * used: ServerControl_RecoverHPCore's effect, HP and gauge, then the handler's line with the
 * holder and the item. Its damage to a holder of another type has no sequence here. */
function blackSludge(scene: EffectScene, event: EventOf<'heal'>, who: InPlace, name: string) {
  return [
    ...recoverHp(scene, event.who, event.hp, who),
    message(scene, LINES.blackSludge, [who.monId, gen5Item(name)]),
  ]
}

/** An item's heal: one of HP_ITEMS' or Black Sludge's. Leftovers' stays with hits.ts. */
function itemHeal(scene: EffectScene, event: EventOf<'heal'>) {
  const who = scene.state.inPlace(event.who)
  const id = causeId('item', event.cause)
  const name = event.cause?.name ?? ''
  if (who === undefined) return undefined
  const line = hpLine(id)
  if (line !== undefined) return restoredHp(scene, event, who, line)
  return id === 'blacksludge' ? blackSludge(scene, event, who, name) : undefined
}

/** The end of the item that `who` ate on the line before `at`. A berry that Pluck or Bug Bite took
 * from another Pokémon is none of its own. */
export function eatenBefore(
  { events, at }: Pick<EffectScene, 'events' | 'at'>,
  who: PokemonRef,
): EventOf<'itemEnd'> | undefined {
  const end = events[at - 1]
  if (end?.kind !== 'itemEnd' || !isEaten(end)) return undefined
  return sameRef(end.who, who) ? end : undefined
}

/** A raise by a berry of STAT_BERRIES (BattleHandler_StatChange): ServerDisplay_StatChange's ops
 * with the line that names the item, then the Pokémon's own berry used up. */
function berryRaise(scene: EffectScene, event: EventOf<'statChange'>) {
  const who = scene.state.inPlace(event.who)
  const { cause } = event
  if (who === undefined || cause === undefined) return undefined
  if (!STAT_BERRIES.includes(causeId('item', cause) ?? '')) return undefined
  const berry = gen5Item(cause.name)
  const change = [battleConstant(scene, GEN5_STAGE[event.stat]), event.stages]
  return [
    ...raiseOps(who.monId, change),
    message(scene, LINES.itemRaisedStat, [who.monId, berry, ...change]),
    ...(eatenBefore(scene, event.who) ? itemGone(scene, who.monId, berry) : []),
  ]
}

/** HandlerAirBalloonMemberIn through BattleHandler_Message: the line as its holder comes in. An
 * item the log reveals by a move or an ability has no sequence here. */
function airBalloon(scene: EffectScene, event: EventOf<'item'>) {
  const who = scene.state.inPlace(event.who)
  if (
    who === undefined ||
    event.cause !== undefined ||
    effectId('item', event.item) !== 'airballoon'
  ) {
    return undefined
  }
  return [message(scene, LINES.airBalloon, [who.monId])]
}

/** The held items' sequences by the kind of event they write. */
export const ITEM_SEQUENCES = {
  itemEnd,
  heal: itemHeal,
  effectActivate: custapBerry,
  damage: itemDamage,
  statChange: berryRaise,
  item: airBalloon,
} as const satisfies Sequences
