// The field (plan §6): weather, conditions on one side and on the whole field. A weather a move
// starts is set first and then said, since the move's animation carries it; a Max Move's plays
// the weather's animation between the two (`max-moves.ts`, #135). The weather of each turn is
// said and then played (`BattleScript_DamagingWeatherContinues`); a weather that ends is cleared,
// then said. A weather an ability starts is set, said and then played, inside the
// ability's pop-up (`inCausePopUp`), as `BattleScript_WeatherAbilityActivates` orders it
// (`data/battle_scripts_1.s` of the pinned expansion, the Sand Spit branch left out):
//
//   pause B_WAIT_TIME_SHORT
//   call BattleScript_AbilityPopUp
//   printfromtable gAbilityWeatherChangeStringId
//   waitstate
//   playanimation_var BS_BATTLER_0, sB_ANIM_ARG1
//
// `sB_ANIM_ARG1` is the weather's own animation, the one its upkeep plays (`src/battle_util.c`).
// No `waitmessage` stands between the line and the animation, so the line takes PRINT_WAIT none
// where the stream plays the animation (#146, `line-wait.ts`).
// A weather the stream lacks (Gen 6's and 7's Strong Winds, Harsh Sunshine and Heavy Rain) clears
// the stream's weather as it starts, so the game forgets the rain it replaced (D12); its start and
// its turns list the look the stream lacks. Snow is the stream's own since version 4 (#89).
// Side conditions are a line each; the stream holds no state for them, since the game shows none.
// A terrain is a line inside its Surge ability's pop-up (`BattleScript_ElectricSurgeActivates`
// and the other Surges) or after its move's animation, and a line at its end
// (`BattleScript_TerrainEnds`). Hadron Engine says its own line in place of the terrain's
// (`BattleScript_HadronEngineActivates`). Around each line TERRAIN and the background's fade play
// as `terrain.ts` places them (#146). A room and Gravity are a line as each starts and ends, after
// its move's animation; the game shows no state for them (#171, `phrases-rooms.ts`).
import type { WeatherName } from '@pkmn/client'
import { toID } from '@pkmn/dex'

import type { NoStatePhase } from '../../script/details'
import { mechanicGap } from '../fallbacks'
import type { Anim, Weather } from '../stream/instructions'
import {
  fieldActivated,
  sideEnded,
  sideStarted,
  terrainText,
  weatherText,
} from '../text/phrases-field'
import { terrainByAbility } from '../text/phrases-items'
import { roomText } from '../text/phrases-rooms'
import type { Context, EventOf } from './context'
import { LINE_WAITS, type LineWait } from './line-wait'
import { byMaxMove } from './max-moves'
import { clearTerrain, fadeBackground } from './terrain'

interface Shown {
  readonly weather: Weather
  /** Played each turn and after an ability starts the weather. */
  readonly anim: Anim
}

const WEATHERS: Partial<Readonly<Record<WeatherName, Shown>>> = {
  Rain: { weather: 'rain', anim: 'rainContinues' },
  Sun: { weather: 'sun', anim: 'sunContinues' },
  Sand: { weather: 'sand', anim: 'sandstormContinues' },
  Hail: { weather: 'hail', anim: 'hailContinues' },
  Snow: { weather: 'snow', anim: 'snowContinues' },
}

/** The look of a weather the stream lacks, listed at its start and on each of its turns. */
const LACKING: Readonly<Partial<Record<EventOf<'weather'>['phase'], NoStatePhase>>> = {
  start: 'start',
  upkeep: 'upkeep',
}

export function weather(event: EventOf<'weather'>, ctx: Context): void {
  const shown = WEATHERS[event.weather]
  holdWeather(event, shown, ctx)
  const play = () => {
    if (shown)
      ctx.emit(event.line, { op: 'anim', side: ctx.active.fieldPosition(), anim: shown.anim })
  }
  if (byMaxMove(event, ctx)) play()
  const after = shown && playsAfterText(event) ? lineWaitOf(event) : undefined
  ctx.print(event.line, weatherText(event.weather, event.phase), after)
  if (playsAfterText(event)) play()
}

/** The scripts of a weather an ability starts whose line is not the weather script's own. */
const ABILITY_LINES: Readonly<Record<string, LineWait>> = {
  sandspit: LINE_WAITS.sandSpit,
  orichalcumpulse: LINE_WAITS.orichalcumPulse,
}

/** The wait after the line of a weather an ability starts, which its animation follows. */
function lineWaitOf({ phase, cause }: EventOf<'weather'>): LineWait | undefined {
  if (phase !== 'start' || cause?.kind !== 'ability') return undefined
  return ABILITY_LINES[toID(cause.name)] ?? LINE_WAITS.weatherByAbility
}

/**
 * The stream's weather: set as a weather starts and cleared as it ends. A weather the stream lacks
 * clears it as it starts and lists its look.
 */
function holdWeather(event: EventOf<'weather'>, shown: Shown | undefined, ctx: Context): void {
  const { line, phase } = event
  if (phase === 'start') ctx.emit(line, { op: 'weather', weather: shown?.weather ?? 'none' })
  if (phase === 'end' && shown) ctx.emit(line, { op: 'weather', weather: 'none' })
  const lacking = LACKING[phase]
  if (!shown && lacking !== undefined) ctx.note(line, mechanicGap(event.weather, lacking))
}

/** The upkeep and an ability's start play the weather; a move's animation carries its own. */
const playsAfterText = ({ phase, cause }: EventOf<'weather'>) =>
  phase === 'upkeep' || (phase === 'start' && cause?.kind === 'ability')

/** A side start by a move names its user, the Pokémon whose move the log shows last there. */
export function sideStart({ side, condition, line }: EventOf<'sideStart'>, ctx: Context): void {
  const user = ctx.mover?.side === side ? ctx.mon(ctx.mover) : undefined
  ctx.print(line, sideStarted(side, condition, user))
}

export function sideEnd(event: EventOf<'sideEnd'>, ctx: Context): void {
  const { side, condition, source, cause, line } = event
  ctx.print(line, sideEnded(side, condition, source && ctx.mon(source), cause))
}

export function fieldActivate({ effect, line }: EventOf<'fieldActivate'>, ctx: Context): void {
  ctx.print(line, fieldActivated(effect))
}

/**
 * A terrain's start, which TERRAIN set before (`terrain.ts`): its line and the fade to its
 * background. An ability with a line of its own says that one in place of the terrain's (Hadron
 * Engine). A room's start and Gravity's are their line alone.
 */
export function fieldStart(event: EventOf<'fieldStart'>, ctx: Context): void {
  const { condition, cause, source, line } = event
  const setter = source && ctx.mon(source)
  const own =
    cause?.kind === 'ability' && setter !== undefined
      ? terrainByAbility(setter, cause.name)
      : undefined
  ctx.print(line, own ?? roomText(condition, 'start', setter) ?? terrainText(condition, 'start'))
  fadeBackground(event, ctx)
}

/** A terrain's end: TERRAIN none, its line and the fade back. A room's end is its line alone. */
export function fieldEnd(event: EventOf<'fieldEnd'>, ctx: Context): void {
  const { condition, line } = event
  clearTerrain(event, ctx)
  ctx.print(line, roomText(condition, 'end') ?? terrainText(condition, 'end'))
  fadeBackground(event, ctx)
}
