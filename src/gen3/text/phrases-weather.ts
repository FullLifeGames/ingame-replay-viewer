// The weathers' lines (plan §5): each weather's start, its turn's end and its end, as the pinned
// expansion says them, and the lines of Gen 6's and 7's primal weathers (#227): a move or an
// ability whose weather they keep out, a move they stop and a hit the strong winds weaken.
import type { WeatherName } from '@pkmn/client'
import { toID } from '@pkmn/dex'

import { type Phrase, tagged } from './template'

type Phase = 'start' | 'upkeep' | 'end'

export const WEATHER_TEMPLATES = {
  rainStart: tagged('STRINGID_STARTEDTORAIN', () => 'It started to rain!'),
  sandStart: tagged('STRINGID_SANDSTORMBREWED', () => 'A sandstorm kicked up!'),
  sunStart: tagged('STRINGID_SUNLIGHTGOTBRIGHT', () => 'The sunlight turned harsh!'),
  hailStart: tagged('STRINGID_STARTEDHAIL', () => 'It started to hail!'),
  snowStart: tagged('STRINGID_STARTEDSNOW', () => 'It started to snow!'),
  rainUpkeep: tagged('STRINGID_RAINCONTINUES', () => 'Rain continues to fall.'),
  sandUpkeep: tagged('STRINGID_SANDSTORMRAGES', () => 'The sandstorm is raging.'),
  sunUpkeep: tagged('STRINGID_SUNLIGHTSTRONG', () => 'The sunlight is strong.'),
  hailUpkeep: tagged('STRINGID_HAILCONTINUES', () => 'The hail is crashing down.'),
  snowUpkeep: tagged('STRINGID_SNOWCONTINUES', () => 'Snow continues to fall.'),
  rainEnd: tagged('STRINGID_RAINSTOPPED', () => 'The rain stopped.'),
  sandEnd: tagged('STRINGID_SANDSTORMSUBSIDED', () => 'The sandstorm subsided.'),
  sunEnd: tagged('STRINGID_SUNLIGHTFADED', () => 'The sunlight faded.'),
  hailEnd: tagged('STRINGID_HAILSTOPPED', () => 'The hail stopped.'),
  snowEnd: tagged('STRINGID_SNOWSTOPPED', () => 'The snow stopped.'),
  sunPrimalStart: tagged('STRINGID_EXTREMELYHARSHSUNLIGHT', () => {
    return 'The sunlight turned extremely harsh!'
  }),
  rainPrimalStart: tagged('STRINGID_HEAVYRAIN', () => 'A heavy rain began to fall!'),
  windsStart: tagged('STRINGID_MYSTERIOUSAIRCURRENT', () => {
    return 'Mysterious strong winds are protecting Flying-type Pokémon!'
  }),
  sunPrimalEnd: tagged('STRINGID_EXTREMESUNLIGHTFADED', () => {
    return 'The extremely harsh sunlight faded!'
  }),
  rainPrimalEnd: tagged('STRINGID_HEAVYRAINLIFTED', () => 'The heavy rain has lifted!'),
  windsEnd: tagged('STRINGID_STRONGWINDSDISSIPATED', () => {
    return 'The mysterious strong winds have dissipated!'
  }),
  // The strong winds' turn and what they say to a weather they keep out.
  windsBlowOn: tagged('STRINGID_MYSTERIOUSAIRCURRENTBLOWSON', () => {
    return 'The mysterious strong winds blow on regardless!'
  }),
  sunNotLessened: tagged('STRINGID_EXTREMELYHARSHSUNLIGHTWASNOTLESSENED', () => {
    return 'The extremely harsh sunlight was not lessened at all!'
  }),
  noRelief: tagged('STRINGID_NORELIEFROMHEAVYRAIN', () => {
    return 'There is no relief from this heavy rain!'
  }),
  waterEvaporated: tagged('STRINGID_MOVEEVAPORATEDINTHEHARSHSUNLIGHT', () => {
    return 'The Water-type attack evaporated in the extremely harsh sunlight!'
  }),
  fireFizzled: tagged('STRINGID_MOVEFIZZLEDOUTINTHEHEAVYRAIN', () => {
    return 'The Fire-type attack fizzled out in the heavy rain!'
  }),
  windsWeakened: tagged('STRINGID_ATTACKWEAKENEDBSTRONGWINDS', () => {
    return 'The mysterious strong winds weakened the attack!'
  }),
}

const T = WEATHER_TEMPLATES

const WEATHER: Readonly<Record<WeatherName, Readonly<Record<Phase, () => string>>>> = {
  Rain: { start: T.rainStart.render, upkeep: T.rainUpkeep.render, end: T.rainEnd.render },
  Sand: { start: T.sandStart.render, upkeep: T.sandUpkeep.render, end: T.sandEnd.render },
  Sun: { start: T.sunStart.render, upkeep: T.sunUpkeep.render, end: T.sunEnd.render },
  Hail: { start: T.hailStart.render, upkeep: T.hailUpkeep.render, end: T.hailEnd.render },
  Snow: { start: T.snowStart.render, upkeep: T.snowUpkeep.render, end: T.snowEnd.render },
  // A primal weather's turn is the ordinary rain's or sun's, for two of the three.
  'Heavy Rain': {
    start: T.rainPrimalStart.render,
    upkeep: T.rainUpkeep.render,
    end: T.rainPrimalEnd.render,
  },
  'Harsh Sunshine': {
    start: T.sunPrimalStart.render,
    upkeep: T.sunUpkeep.render,
    end: T.sunPrimalEnd.render,
  },
  'Strong Winds': {
    start: T.windsStart.render,
    upkeep: T.windsBlowOn.render,
    end: T.windsEnd.render,
  },
}

/** The weather's start (by a move or an ability alike), its turn's end and its end. */
export function weatherText(weather: WeatherName, phase: Phase): Phrase {
  return { text: WEATHER[weather][phase]() }
}

export interface PrimalText {
  /** The line to a move or an ability whose weather this one keeps out. */
  readonly keeps: 'sunNotLessened' | 'noRelief' | 'windsBlowOn'
  /** The line to a damaging move this one stops. */
  readonly stops?: string
}

/** The primal weathers by the id of the condition that a `[from]` names. */
const PRIMALS: Readonly<Record<string, PrimalText>> = {
  desolateland: { keeps: 'sunNotLessened', stops: T.waterEvaporated.render() },
  primordialsea: { keeps: 'noRelief', stops: T.fireFizzled.render() },
  deltastream: { keeps: 'windsBlowOn' },
}

/** The primal weather `cause` names, if it names one. */
export const primalOf = (cause: string): PrimalText | undefined => PRIMALS[toID(cause)]
