// Rules for the effects on one Pokémon: volatile effects such as Substitute, the effects of a
// single turn and until the next move, copied stat stages, items and abilities.

import { toID } from '@pkmn/dex'

import { ScriptError } from '../errors'
import type { EffectActivateEvent } from '../effect-events'
import type { ScriptEvent } from '../events'
import { keywordDetail } from '../details'
import { isMaxGuard } from '../max-guard'
import {
  causeOf,
  effectOf,
  flagsOf,
  foesInPlace,
  refIfAny,
  refOf,
  refOfPokemon,
  zEffectOf,
} from '../refs'
import type { PlacedRef } from '../types'
import type { RuleInput, Rules } from './index'

type ItemInput = RuleInput<'|-item|'>
type ActivateInput = RuleInput<'|-activate|'>

/**
 * The holder an item line tells: its Pokémon, or for Frisk's Gen 5 line, which names none, the one
 * foe in place of the Pokémon of `[of]`, the only one Frisk can have looked at (#117). With two
 * foes in place the line tells no holder, and the text says so.
 */
function itemHolder({ line, args: [, who], kwArgs, battle }: ItemInput): PlacedRef | string {
  if (who) return refOf(battle, who, line)
  const foes = foesInPlace(battle, kwArgs.of ?? '', line)
  const [foe] = foes
  if (foe !== undefined && foes.length === 1) return refOfPokemon(foe, line)
  const count = String(foes.length)
  return `${effectOf(kwArgs.from ?? '').name} names no holder among the ${count} foes in place`
}

/** The item event of a line whose holder `itemHolder` tells. */
function itemShown(input: ItemInput): ScriptEvent[] {
  const { line, args, kwArgs, battle } = input
  const who = itemHolder(input)
  if (typeof who === 'string') throw new ScriptError(line, who)
  return [{ kind: 'item', line, who, item: args[2], ...causeOf(kwArgs, battle, line) }]
}

/**
 * The ability an activation replaces when the ability passes itself on to the Pokémon of `[of]`
 * (Mummy, #117): the line names the one it replaces and no second one. An activation that names two
 * abilities swaps them, which no event holds yet.
 */
function replacedAbility({ args: [, , effect], kwArgs }: ActivateInput): string | undefined {
  const { ability, ability2 } = kwArgs
  if (effectOf(effect).kind !== 'ability' || ability2 || !ability) return undefined
  return ability
}

/** The Pokémon of `[of]` takes on the holder's ability, as the other changes of ability read. */
function abilityPassed(input: ActivateInput, replaces: string): ScriptEvent {
  const {
    line,
    args: [, holder, effect, of],
    battle,
  } = input
  const cause = effectOf(effect)
  return {
    kind: 'ability',
    line,
    who: refOf(battle, of ?? '', line),
    ability: cause.name,
    replaces,
    cause,
    source: refOf(battle, holder, line),
  }
}

/** Max Guard's activation, a block as @pkmn/protocol makes Protect's (`max-guard.ts`). */
function maxGuardBlock({ line, args: [, ident, name], battle }: ActivateInput) {
  const effect = effectOf(name)
  if (effect.kind !== 'move' || !isMaxGuard(effect.name)) return undefined
  return { kind: 'block', line, who: refOf(battle, ident, line), effect } satisfies ScriptEvent
}

/** The one activation whose item an event holds: the item Poltergeist attacks with. */
const POLTERGEIST = 'poltergeist'

/** Whether the activation names an item no event holds, such as Symbiosis's. */
function namesOtherItem({ args: [, , effect], kwArgs }: ActivateInput): boolean {
  return 'item' in kwArgs && toID(effectOf(effect).name) !== POLTERGEIST
}

/** Any other activation: the effect on its Pokémon, with the Pokémon of `[of]` as its source. */
function activation(input: ActivateInput): EffectActivateEvent {
  const {
    line,
    args: [, ident, effect, of],
    kwArgs,
    battle,
  } = input
  const who = refIfAny(battle, ident, line)
  const source = refIfAny(battle, of, line)
  return {
    kind: 'effectActivate',
    line,
    ...(who ? { who } : {}),
    effect: effectOf(effect),
    ...(source ? { source } : {}),
    ...(kwArgs.item ? { item: kwArgs.item } : {}),
    ...flagsOf(kwArgs, ['damage', 'consumed']),
    ...(kwArgs.fromitem ? { fromItem: true as const } : {}),
  }
}

/** Why an activation stays a dropped line: an ability or an item that no event holds. */
function activationUnsupported(input: ActivateInput): string | undefined {
  if ('ability' in input.kwArgs && replacedAbility(input) === undefined) {
    return keywordDetail('ability')
  }
  return namesOtherItem(input) ? keywordDetail('item') : undefined
}

export const EFFECT_RULES = {
  // A partial trap starts as `-activate|…|move: Fire Spin|[of] …`; the parser turns it into this.
  // The third argument is what the effect names beside it, such as Disable's move (plan D14).
  '|-start|': {
    arity: 3,
    reads: ['from', 'of', 'silent', 'fatigue', 'zeffect'],
    build: ({ line, args: [, who, effect, detail], kwArgs, battle }) => [
      {
        kind: 'effectStart',
        line,
        who: refOf(battle, who, line),
        effect: effectOf(effect),
        ...(detail ? { detail } : {}),
        ...causeOf(kwArgs, battle, line),
        ...flagsOf(kwArgs, ['silent', 'fatigue']),
        ...zEffectOf(kwArgs),
      },
    ],
  },
  // A partial trap's `[partiallytrapped]` maps to nothing: the effect names the trapping move.
  // `[interrupt]` ends a Sky Drop before its hit: Gravity, a failed hit turn or its user's faint.
  '|-end|': {
    arity: 2,
    reads: ['from', 'of', 'silent', 'partiallytrapped', 'interrupt'],
    build: ({ line, args: [, who, effect], kwArgs, battle }) => [
      {
        kind: 'effectEnd',
        line,
        who: refOf(battle, who, line),
        effect: effectOf(effect),
        ...causeOf(kwArgs, battle, line),
        ...flagsOf(kwArgs, ['silent', 'interrupt']),
      },
    ],
  },
  // The parser moves `[of]` into the third argument: Trick names its target there. It moves the
  // abilities an activation names into `[ability]` and `[ability2]`, and the item of Poltergeist
  // and Symbiosis into `[item]`.
  '|-activate|': {
    arity: 3,
    reads: ['of', 'damage', 'consumed', 'ability', 'ability2', 'item', 'fromitem'],
    // Tested by the key, as `unreadPart` tests: Skill Swap's bare line sets it with no value.
    unsupported: activationUnsupported,
    build: (input) => {
      const replaces = replacedAbility(input)
      if (replaces !== undefined) return [abilityPassed(input, replaces)]
      return [maxGuardBlock(input) ?? activation(input)]
    },
  },
  // The client copies the target's boosts, types and moves; the script keeps who turned into whom,
  // and the ability that did it (Imposter's `[from]`).
  '|-transform|': {
    arity: 2,
    reads: ['from'],
    build: ({ line, args: [, who, into], kwArgs, battle }) => [
      {
        kind: 'transform',
        line,
        who: refOf(battle, who, line),
        into: refOf(battle, into, line),
        ...causeOf(kwArgs, battle, line),
      },
    ],
  },
  '|-singleturn|': {
    arity: 2,
    reads: ['of', 'zeffect'],
    build: ({ line, args: [, who, effect], kwArgs, battle }) => [
      {
        kind: 'singleTurn',
        line,
        who: refOf(battle, who, line),
        effect: effectOf(effect),
        ...causeOf(kwArgs, battle, line),
        ...zEffectOf(kwArgs),
      },
    ],
  },
  '|-singlemove|': {
    arity: 2,
    reads: [],
    build: ({ line, args: [, who, effect], battle }) => [
      { kind: 'singleMove', line, who: refOf(battle, who, line), effect: effectOf(effect) },
    ],
  },
  // The client copies the stages; the script keeps who took them from whom.
  '|-copyboost|': {
    arity: 2,
    reads: ['from'],
    build: ({ line, args: [, who, from], kwArgs, battle }) => [
      {
        kind: 'copyBoost',
        line,
        who: refOf(battle, who, line),
        from: refOf(battle, from, line),
        ...causeOf(kwArgs, battle, line),
      },
    ],
  },
  '|-item|': {
    arity: 2,
    reads: ['from', 'of'],
    unsupported: (input) => {
      const who = itemHolder(input)
      return typeof who === 'string' ? who : undefined
    },
    build: itemShown,
  },
  '|-enditem|': {
    arity: 2,
    // `[move]` names the move a Gem strengthened (`[from] gem`); the cause already says the Gem.
    reads: ['from', 'of', 'eat', 'weaken', 'silent', 'move'],
    build: ({ line, args: [, who, item], kwArgs, battle }) => [
      {
        kind: 'itemEnd',
        line,
        who: refOf(battle, who, line),
        item,
        ...causeOf(kwArgs, battle, line),
        ...(kwArgs.eat ? { eaten: true } : {}),
        ...(kwArgs.weaken ? { weakened: true } : {}),
        ...flagsOf(kwArgs, ['silent']),
      },
    ],
  },
  // `[fail]` marks an ability whose weather a primal weather keeps out.
  '|-ability|': {
    arity: 3,
    reads: ['from', 'of', 'fail'],
    build: ({ line, args: [, who, ability, detail], kwArgs, battle }) => [
      {
        kind: 'ability',
        line,
        who: refOf(battle, who, line),
        ability,
        ...(detail ? { detail } : {}),
        ...causeOf(kwArgs, battle, line),
        ...flagsOf(kwArgs, ['fail']),
      },
    ],
  },
} satisfies Rules
