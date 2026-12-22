// A spread move on screen (#160): its animation once those it does not hit have said so, then every
// hit and every bar at the same time, as the pinned expansion plays them (`CancelerHitAnimation`,
// `CancelerHealthBarUpdate`, src/battle_move_resolution.c). The lines of each Pokémon hit follow
// where `spread-order.ts` puts their events.
import type { ScriptEvent } from '../../script/events'
import type { Context, EventOf } from './context'
import { bar, moveBar } from './max-hp'
import { isHit, type SpreadHit, type SpreadOrder } from './spread-order'

/**
 * Plays the move in hand by `play`. A spread move waits for the lines before its animation and then
 * plays its hits too; before the lines of each later target the text box empties
 * (`BattleScript_FlushMessageBox`).
 */
export function playInOrder(event: EventOf<'move' | 'anim'>, play: () => void, ctx: Context): void {
  const order = ctx.spreads.get(event)
  if (order === undefined) {
    play()
    return
  }
  for (const first of order.targets.flatMap((own) => own.slice(0, 1)).slice(1)) {
    ctx.playFirst.set(first, () => {
      ctx.emit(first.line, { op: 'flushTextBox' })
    })
  }
  const playAll = () => {
    play()
    hitAll(event, order, ctx)
  }
  const next = order.before.length === 0 ? undefined : ctx.near(order.before.length + 1)
  if (next === undefined) playAll()
  else ctx.playFirst.set(next, playAll)
}

/** Before the handler of `event`: what waited for the events before it. */
export function playWaiting(event: ScriptEvent, ctx: Context): void {
  ctx.playFirst.get(event)?.()
}

/**
 * The hits of a spread move together, then its bars; the events of both then say their lines alone.
 * Two Pokémon that share a place in the game's team move their bars one by one (#160, D7).
 */
function hitAll({ user }: EventOf<'move' | 'anim'>, { targets }: SpreadOrder, ctx: Context): void {
  const hits = targets.flatMap((own) => own.filter(isHit).slice(0, 1))
  ctx.spread = { user, hits }
  const effectiveness = soundOf(hits)
  together(hits, ctx, ({ who, line }) => {
    ctx.emit(line, { op: 'hit', side: ctx.positionOf(who), effectiveness })
  })
  const damages = hits.filter((hit) => hit.kind === 'damage')
  if (damages.length === 1 || damages.some(({ who }) => ctx.active.isTwice(who))) {
    for (const damage of damages) bar(damage, ctx)
  } else {
    together(damages, ctx, (damage) => {
      moveBar(damage, ctx)
    })
  }
  for (const hit of hits) ctx.playedAhead.add(hit)
}

/** What `play` writes for each of `hits`, at the same time; one alone plays as it is. */
function together<H extends SpreadHit>(
  hits: readonly H[],
  ctx: Context,
  play: (hit: H) => void,
): void {
  const [first] = hits
  if (first !== undefined && hits.length > 1) {
    ctx.emit(first.line, { op: 'together', count: hits.length })
  }
  hits.forEach(play)
}

/**
 * The one sound of all hits (`UpdateEffectivenessResultFlagsForDoubleSpreadMoves`): super effective
 * if any is, else the last one's.
 */
function soundOf(hits: readonly SpreadHit[]) {
  const heard = hits.some(({ effectiveness }) => effectiveness === 'super')
  return heard ? 'super' : (hits.at(-1)?.effectiveness ?? 'normal')
}
