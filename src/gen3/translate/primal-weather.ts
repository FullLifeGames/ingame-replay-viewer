// The primal weathers of Gen 6 and 7 (#227) where the pinned expansion does something an ordinary
// weather does not (`data/battle_scripts_1.s`, `src/battle_move_resolution.c`). Heavy rain,
// extremely harsh sunlight and the strong winds start and go on as `field.ts` plays every weather.
// Their end has no `waitmessage` (`trytoclearprimalweather`), and on a switch it comes after the
// Pokémon is back in its ball, before the next one comes out; the log puts it before the switch. A
// move or an ability whose weather they keep out pauses and says so, a damaging move they stop
// too. The strong winds say once a move, before its animation, that they weakened the attack.
import { Dex, toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import { type PrimalText, primalOf, WEATHER_TEMPLATES, weatherText } from '../text/phrases-weather'
import type { Context, EventOf } from './context'
import { LINE_WAITS } from './line-wait'
import { WEATHER_PAUSES } from './line-pause'
import { eventsOfMove, moveInHand } from './move-events'

const PRIMAL_NAMES: ReadonlySet<string> = new Set(['Heavy Rain', 'Harsh Sunshine', 'Strong Winds'])

const STRONG_WINDS = 'deltastream'

type WeatherEvent = EventOf<'weather'>

/** Writes the pause of `row`'s script and its line. */
function paused(row: keyof typeof WEATHER_PAUSES, line: number, text: string, ctx: Context): void {
  ctx.emit(line, { op: 'pause', wait: WEATHER_PAUSES[row].wait, lead: 0 })
  ctx.print(line, text)
}

/** Whether `event` is the end of a primal weather. */
export const isPrimalEnd = (
  event: ScriptEvent | undefined,
): event is WeatherEvent & { readonly phase: 'end' } =>
  event?.kind === 'weather' && event.phase === 'end' && PRIMAL_NAMES.has(event.weather)

/** Whether the end in hand waits for the withdraw of the switch right after it. */
export function endWaits(ctx: Context): boolean {
  const next = ctx.near(1)
  return next?.kind === 'switchIn' && next.replaces !== undefined
}

/** Clears a primal weather and says so, with no wait after the line. */
export function endPrimal({ weather, line }: WeatherEvent, ctx: Context): void {
  ctx.emit(line, { op: 'weather', weather: 'none' })
  ctx.print(line, weatherText(weather, 'end'), LINE_WAITS.primalWeatherEnds)
}

/** After the withdraw: the end of a primal weather that the log puts just before the switch. */
export function primalOverOnSwitch(ctx: Context): void {
  const before = ctx.near(-1)
  if (isPrimalEnd(before)) endPrimal(before, ctx)
}

/** The line of a primal weather that keeps a weather out. */
function keptOut({ keeps }: PrimalText, line: number, ctx: Context): void {
  paused(keeps, line, WEATHER_TEMPLATES[keeps].render(), ctx)
}

/**
 * A `-fail` that a primal weather caused: a damaging move it stopped, or a weather move, which
 * goes on to "But it failed!" (`Cmd_setfieldweather` calls `BattleScript_FailOnPrimalWeather` and
 * returns to the move's script). False for any other failure.
 */
export function primalFail({ cause, effect, line }: EventOf<'fail'>, ctx: Context): boolean {
  const primal = cause && primalOf(cause.name)
  if (primal === undefined || effect === undefined) return false
  if (Dex.moves.get(effect.name).category === 'Status') {
    keptOut(primal, line, ctx)
    return false
  }
  if (primal.stops === undefined) return false
  paused('moveStopped', line, primal.stops, ctx)
  return true
}

/**
 * The line of an ability whose weather a primal weather keeps out, inside its pop-up, which the
 * caller shows (`BattleScript_BlockedByPrimalWeather`).
 */
export function primalKeepsAbility(event: EventOf<'ability'>, ctx: Context): void {
  const primal = event.cause && primalOf(event.cause.name)
  if (primal !== undefined) keptOut(primal, event.line, ctx)
}

/** Whether `event` tells that the strong winds weakened a hit, in either spelling of the log. */
const weakens = (event: ScriptEvent) =>
  (event.kind === 'fieldActivate' || event.kind === 'effectActivate') &&
  toID(event.effect.name) === STRONG_WINDS

/**
 * Before the animation of a move, among its `events`: the strong winds' line, once for the move
 * however many hits and targets they weaken.
 */
export function sayWindsAhead(events: readonly ScriptEvent[], ctx: Context): void {
  const winds = events.filter(weakens)
  const [first] = winds
  if (first === undefined) return
  if (!winds.some((event) => ctx.playedAhead.has(event))) {
    paused('windsWeaken', first.line, WEATHER_TEMPLATES.windsWeakened.render(), ctx)
  }
  for (const event of winds) ctx.playedAhead.add(event)
}

/**
 * The strong winds' line where the log has it, for a move that plays no animation and one that
 * says its lines before it (a spread move); false for any other event.
 */
export function windsActivate(event: ScriptEvent, ctx: Context): boolean {
  if (!weakens(event)) return false
  if (ctx.playedAhead.has(event)) return true
  const move = moveInHand(ctx.script, ctx.at)
  const own = move && eventsOfMove(ctx.script, move, ctx.script.events.indexOf(move) + 1)
  sayWindsAhead(own?.includes(event) === true ? own : [event], ctx)
  return true
}
