// What an item, Sturdy or Endure puts beside a move's hit (#202), each in the place pokebw2's
// src/battle/btl_server_flow.c gives it:
// - a Gem (CommonGemDecide) as ServerControl_DamageMove opens: after the move's line and the lines
//   of the targets taken out, and before the move's look (move-open.ts). A move that missed its
//   last target never gets there, and the Gem stays;
// - a berry that weakens the hit (HandlerCommonResistBerryDamageAfter) at
//   ServerControl_BeforeDamageDisplay: after the look and before the HP drops of its group;
// - a Focus Sash, a Focus Band, Sturdy and Endure (ServerControl_Endure) after the HP drops, the
//   effectiveness and the critical hits' lines of the whole group.
// The log writes a berry and an endured hit ahead of the `-damage` line they belong to, so their
// own events write nothing (moves.ts) and the hit writes them in their place (hits.ts, spread.ts,
// multi-hit.ts). Pure: every number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { PkmNumbers, TextNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { BattleState } from './battle-state.ts'
import type { Action } from './blocks.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { inPopup, message } from './effect-scene.ts'
import { itemGone } from './held-item.ts'
import { causeId, effectId, gen5, gen5Item, gen5Move } from './names.ts'
import type { EventOf } from './rules.ts'
import { refKey } from './slots.ts'

/** What these sequences take: the action of the hit, the battle state, the lines and the items. */
export interface HitItemScene {
  readonly state: Pick<BattleState, 'placed'>
  readonly numbers: { readonly text: TextNumbers; readonly pkm: Pick<PkmNumbers, 'items'> }
  readonly action: Action
}

type Hit = EventOf<'damage'>

/** The Gem that the user of the move that opens `action` spends on it (`[from] gem`), if any. */
export function gemOf(action: Action): EventOf<'itemEnd'> | undefined {
  const [move] = action
  if (move?.kind !== 'move') return undefined
  return action.find(
    (event): event is EventOf<'itemEnd'> =>
      event.kind === 'itemEnd' &&
      event.cause?.name === 'gem' &&
      gen5.items.get(event.item)?.isGem === true &&
      refKey(event.who) === refKey(move.user),
  )
}

/** CommonGemDecide through BattleHandler_ConsumeItem: the held item used, the standard line with
 * the Gem and the move, then the Gem used up. */
export function gemCommands(
  scene: HitItemScene,
  gem: EventOf<'itemEnd'>,
  move: string,
): ServerCommand[] {
  const { monId } = scene.state.placed(gem.who, gem.line)
  const item = gen5Item(gem.item)
  return [
    { command: 'SC_USE_HELD_ITEM', args: [monId] },
    message(scene, LINES.gemStrengthened, [item, gen5Move(move)]),
    ...itemGone(scene, monId, item),
  ]
}

/** Whether `event` is the second line of a berry that weakens a hit (`[weaken]`). */
const isWeakening = (event: ScriptEvent | undefined): event is EventOf<'itemEnd'> =>
  event?.kind === 'itemEnd' &&
  event.weakened === true &&
  gen5.items.get(event.item)?.isBerry === true

/** Whether `event` is the first line (`[eat]`) of the weakening berry whose second line is
 * `next`. */
const isEatenToWeaken = (event: ScriptEvent, next: ScriptEvent | undefined): boolean =>
  event.kind === 'itemEnd' &&
  event.eaten === true &&
  isWeakening(next) &&
  next.item === event.item &&
  refKey(next.who) === refKey(event.who)

/** What makes a Pokémon hang on, by how the log names it. */
type Endured = 'focussash' | 'focusband' | 'sturdy' | 'endure'

/** Whether the item's end is a Focus Sash that holds, not one that another cause takes. */
const isSash = (event: EventOf<'itemEnd'>): boolean =>
  event.cause === undefined && event.silent !== true && effectId('item', event.item) === 'focussash'

/** Whether the ability's line is Sturdy that holds. */
const isSturdy = (event: EventOf<'ability'>): boolean =>
  event.cause === undefined && effectId('ability', event.ability) === 'sturdy'

/** What `event` says makes its Pokémon endure the hit after it, or undefined. */
function enduredBy(event: ScriptEvent): Endured | undefined {
  if (event.kind === 'itemEnd') return isSash(event) ? 'focussash' : undefined
  if (event.kind === 'ability') return isSturdy(event) ? 'sturdy' : undefined
  if (event.kind !== 'effectActivate') return undefined
  if (causeId('item', event.effect) === 'focusband') return 'focusband'
  return causeId('move', event.effect) === 'endure' ? 'endure' : undefined
}

/** The Pokémon whose hit the event at `at` of `action` waits for: a line of a weakening berry or
 * of an endured hit. */
function waitingAt(action: Action, at: number): PokemonRef | undefined {
  const event = action[at]
  if (event === undefined) return undefined
  const berry = isWeakening(event) || isEatenToWeaken(event, action[at + 1])
  if (!berry && enduredBy(event) === undefined) return undefined
  return 'who' in event ? event.who : undefined
}

/** The hit of the Pokémon that `event` of `action` waits for, as the log writes both: its next
 * damage with no cause. Undefined for an event that waits for none. */
export function hitAwaited(action: Action, event: ScriptEvent): Hit | undefined {
  const at = action.indexOf(event)
  const who = waitingAt(action, at)
  if (who === undefined) return undefined
  return action
    .slice(at + 1)
    .find(
      (one): one is Hit =>
        one.kind === 'damage' && one.cause === undefined && refKey(one.who) === refKey(who),
    )
}

/** HandlerCommonResistBerryDamageAfter through BattleHandler_ConsumeItem: the held item used, the
 * line with the holder and the berry, then the berry used up. */
function weakening(scene: HitItemScene, event: EventOf<'itemEnd'>): ServerCommand[] {
  const { monId } = scene.state.placed(event.who, event.line)
  const berry = gen5Item(event.item)
  return [
    { command: 'SC_USE_HELD_ITEM', args: [monId] },
    message(scene, LINES.berryWeakened, [monId, berry]),
    ...itemGone(scene, monId, berry),
  ]
}

/** ServerControl_Endure by its cause: Endure's line alone; a Focus Sash's (HandlerFocusSashUse
 * through BattleHandler_ConsumeItem) and a Focus Band's (ServerControl_UseHeldItem) line with the
 * item, and the Sash used up; and Sturdy's line in its pop-up (HandlerSturdySurvive). */
function endured(scene: HitItemScene, monId: number, by: Endured): ServerCommand[] {
  if (by === 'endure') return [message(scene, LINES.enduredHit, [monId])]
  if (by === 'sturdy') return inPopup(monId, [message(scene, LINES.sturdyEndured, [monId])])
  const item = gen5Item(by)
  const line = by === 'focussash' ? LINES.focusSash : LINES.focusBand
  return [
    { command: 'SC_USE_HELD_ITEM', args: [monId] },
    message(scene, line, [monId, item]),
    ...(by === 'focussash' ? itemGone(scene, monId, item) : []),
  ]
}

/** The commands beside `hit`: what weakens it, which go out before the HP drops of its group, and
 * what its Pokémon endures it by, which go out after the group's lines. */
export function besideHit(scene: HitItemScene, hit: Hit) {
  const waiting = scene.action.filter((event) => hitAwaited(scene.action, event) === hit)
  return {
    before: waiting.filter(isWeakening).flatMap((berry) => weakening(scene, berry)),
    after: waiting.flatMap((event) => {
      const by = enduredBy(event)
      return by === undefined ? [] : endured(scene, scene.state.placed(hit.who, hit.line).monId, by)
    }),
  }
}
