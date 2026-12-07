// Rules for the lines about the whole field or one side of it: weather, entry hazards, the
// terrains, the rooms and Gravity, and field-wide effects such as Perish Song. Mud Sport and Water
// Sport, which Gen 6 and later log as field conditions, have no rule that shows them yet (#131,
// #171).

import type { WeatherName } from '@pkmn/client'
import { Dex, toID } from '@pkmn/dex'

import { ScriptError } from '../errors'
import { causeOf, effectOf, sideOfArg } from '../refs'
import type { Before, RuleInput, Rules } from './index'

type Phase = 'start' | 'upkeep' | 'end'

/** The weather a line is about: the one that ends for `none`, else the one the client holds. */
function weatherOf(phase: Phase, current: WeatherName | undefined, before: Before, at: number) {
  const weather = phase === 'end' ? before.weather : current
  if (weather === undefined) {
    throw new ScriptError(at, `no weather is active for this ${phase}`)
  }
  return weather
}

function phaseOf(name: string, upkeep: boolean): Phase {
  if (name === 'none') {
    return 'end'
  }
  return upkeep ? 'upkeep' : 'start'
}

/** A terrain, by @pkmn's `terrain` field of the move that sets it. */
const isTerrain = (name: string) => Dex.moves.get(name).terrain !== undefined

/** The rooms and Gravity, by @pkmn's ID of the move that sets each (#171). */
const ROOMS: ReadonlySet<string> = new Set(['trickroom', 'gravity', 'magicroom', 'wonderroom'])

type FieldLine = RuleInput<'|-fieldstart|'> | RuleInput<'|-fieldend|'>

/** Why a field condition's line cannot show: a terrain, a room and Gravity have a rule. */
function unlessShown({ args: [, condition] }: FieldLine): string | undefined {
  const { name } = effectOf(condition)
  if (isTerrain(name) || ROOMS.has(toID(name))) return undefined
  return 'a field condition other than a terrain, a room or Gravity: no rule shows it yet'
}

export const FIELD_RULES = {
  '|-weather|': {
    arity: 1,
    reads: ['from', 'of', 'upkeep'],
    build: ({ line, args: [, name], kwArgs, battle, before }) => {
      const phase = phaseOf(name, kwArgs.upkeep === true)
      const weather = weatherOf(phase, battle.field.weather, before, line)
      return [{ kind: 'weather', line, weather, phase, ...causeOf(kwArgs, battle, line) }]
    },
  },
  '|-sidestart|': {
    arity: 2,
    reads: [],
    build: ({ line, args: [, side, condition], battle }) => [
      {
        kind: 'sideStart',
        line,
        side: sideOfArg(battle, side, line),
        condition: effectOf(condition),
      },
    ],
  },
  '|-sideend|': {
    arity: 2,
    reads: ['from', 'of'],
    build: ({ line, args: [, side, condition], kwArgs, battle }) => [
      {
        kind: 'sideEnd',
        line,
        side: sideOfArg(battle, side, line),
        condition: effectOf(condition),
        ...causeOf(kwArgs, battle, line),
      },
    ],
  },
  '|-fieldactivate|': {
    arity: 1,
    reads: [],
    build: ({ line, args: [, effect] }) => [
      { kind: 'fieldActivate', line, effect: effectOf(effect) },
    ],
  },
  '|-fieldstart|': {
    arity: 1,
    reads: ['from', 'of'],
    unsupported: unlessShown,
    build: ({ line, args: [, condition], kwArgs, battle }) => [
      {
        kind: 'fieldStart',
        line,
        condition: effectOf(condition),
        ...causeOf(kwArgs, battle, line),
      },
    ],
  },
  // Magic Room's end names the room's user (`[of]`).
  '|-fieldend|': {
    arity: 1,
    reads: ['of'],
    unsupported: unlessShown,
    build: ({ line, args: [, condition], kwArgs, battle }) => [
      { kind: 'fieldEnd', line, condition: effectOf(condition), ...causeOf(kwArgs, battle, line) },
    ],
  },
} satisfies Rules
