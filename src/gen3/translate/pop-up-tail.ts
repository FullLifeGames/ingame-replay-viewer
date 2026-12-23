// The frames a battle script of the pinned expansion runs between a pop-up and the next thing it
// shows (#228), one command a frame. ABILITY's op ends `B_WAIT_TIME_SHORT + 2` frames after its
// show and `BattleScript_AbilityPopUp` returns after `B_WAIT_TIME_SHORT + 5`, so the next thing of
// its script waits three frames more; ITEM_POP_UP ends one frame early. An op of the stream that
// shows nothing takes one of those frames, and a script that runs a command first adds one. PAUSE
// none with lead n waits n + 1 frames, its own included. `replay_pop_up_tail.c` measures the
// numbers in the ROM, and `scripts/gen3-pop-up-tail.test.ts` holds the commands to the tree.
import { toID } from '@pkmn/dex'

import { type Op, PAUSE } from '../stream/format'
import type { Instruction, Weather } from '../stream/instructions'
import { abilityOf } from '../tables/lookup'
import type { Placed } from './context'
import { BEHIND_POP_UP } from './line-pause'
import { POP_UP_WAITS } from './pop-up-wait'

/** The frames more than its op's own that follow an ability pop-up, and an item one. */
const ABILITY_TAIL = 3
const ITEM_TAIL = 1

/** The ops that change what the ROM holds and show nothing. */
const SILENT: ReadonlySet<Op> = new Set([
  'weather',
  'printWait',
  'item',
  'moveType',
  'maxHp',
  'terrain',
])

/** The commands one script runs before what its pop-up is followed by. */
export interface Extra {
  /** The battle script's label in `data/battle_scripts_1.s`. */
  readonly script: string
  readonly abilities: readonly string[]
  /** The op right behind the pop-up, for a script told by it; any op where left out. */
  readonly follows?: Op
  readonly commands: number
}

const WEATHER_ABILITIES = POP_UP_WAITS.BattleScript_WeatherAbilityActivates?.abilities ?? []

/**
 * `jumpifability` before the line of a weather, `trystatchanges` before the block of Intimidate,
 * `goto` before the pause of an immunity to a status.
 */
export const EXTRAS: readonly Extra[] = [
  {
    script: 'BattleScript_WeatherAbilityActivates',
    abilities: WEATHER_ABILITIES,
    follows: 'weather',
    commands: 1,
  },
  {
    script: 'BattleScript_IntimidateActivates',
    abilities: ['intimidate'],
    follows: 'pause',
    commands: 1,
  },
  {
    script: 'BattleScript_ImmunityProtected',
    abilities: BEHIND_POP_UP.abilities,
    follows: 'pause',
    commands: 1,
  },
  { script: 'BattleScript_FriskActivates', abilities: ['frisk'], commands: 1 },
  { script: 'BattleScript_MagicianActivates', abilities: ['magician'], commands: 1 },
]

/**
 * The jumps `BattleScript_BlockedByPrimalWeather` runs for the weather that keeps an ability out,
 * before the pause of its line.
 */
export const PRIMAL_JUMPS: Partial<Readonly<Record<Weather, number>>> = {
  harshSun: 1,
  heavyRain: 2,
  strongWinds: 3,
}

interface Keyed extends Omit<Extra, 'abilities'> {
  readonly abilities: ReadonlySet<number>
}

const numbered = (abilities: readonly string[]) =>
  new Set(abilities.map((id) => abilityOf(id).number))

const KEYED: readonly Keyed[] = EXTRAS.map((extra) => ({
  ...extra,
  abilities: numbered(extra.abilities.map(toID)),
}))

const WEATHER_NUMBERS = numbered(WEATHER_ABILITIES)

/** The commands that run first for the pop-up of `ability`, with `next` behind it in `weather`. */
function commandsOf(
  ability: number,
  next: Instruction | undefined,
  weather: Weather | undefined,
): number {
  if (next?.op === 'pause' && weather !== undefined && WEATHER_NUMBERS.has(ability)) {
    return PRIMAL_JUMPS[weather] ?? 0
  }
  const own = KEYED.find(
    ({ abilities, follows }) =>
      abilities.has(ability) && (follows === undefined || follows === next?.op),
  )
  return own?.commands ?? 0
}

/** The frames that the pop-up at `at` of `placed` is followed by, in `weather`. */
function tailAt(placed: readonly Placed[], at: number, weather: Weather | undefined): number {
  const instruction = placed[at]?.instruction
  const rest = placed.slice(at + 1)
  const shown = rest.findIndex(({ instruction: next }) => !SILENT.has(next.op))
  const silent = shown === -1 ? rest.length : shown
  if (instruction?.op === 'itemPopUp') return ITEM_TAIL - silent
  if (instruction?.op !== 'ability' || !instruction.show) return 0
  return ABILITY_TAIL + commandsOf(instruction.ability, rest[0]?.instruction, weather) - silent
}

/** The PAUSEs none that wait `frames` frames, as many as their lead's limit asks for. */
function pauses(line: number, frames: number): Placed[] {
  if (frames <= 0) return []
  const own = Math.min(frames, PAUSE.leadMax + 1)
  const instruction: Instruction = { op: 'pause', wait: 'none', lead: own - 1 }
  return [{ line, instruction }, ...pauses(line, frames - own)]
}

/** `placed` with the frames of each pop-up's script written behind it. */
export function popUpTails(placed: readonly Placed[]): Placed[] {
  let weather: Weather | undefined
  return placed.flatMap((each, at) => {
    const { line, instruction } = each
    if (instruction.op === 'weather') weather = instruction.weather
    return [each, ...pauses(line, tailAt(placed, at, weather))]
  })
}
