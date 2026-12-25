// Rules for the lines around a move: the move itself, its charge turn (`-prepare`), its
// animation alone (`-anim`, Solar Beam in sun), a Pokémon that cannot move, a miss, a failure, a
// one-hit KO, a move without a target, an immunity, a block such as Protect's, the critical hit
// and effectiveness lines that `hits.ts` folds into the hit after them, and the `-hitcount` after
// a multi-hit move. The Z-Move lines of Gen 7 (#131): the Z-Power a Pokémon gathers before its
// Z-Move (`-zpower`), the Z-Move itself, and a Z-Move through protection (`-zbroken`).

import type { Battle, Pokemon } from '@pkmn/client'
import { Dex, toID } from '@pkmn/dex'

import { effectivenessTierDetail } from '../details'
import type { EffectivenessTier } from '../hit-events'
import {
  bySide,
  causeOf,
  effectOf,
  flagsOf,
  numberOf,
  pokemonOf,
  refIfAny,
  refOf,
  refStandingIn,
  targetOf,
} from '../refs'
import type { PlacedRef } from '../types'
import type { RuleInput, Rules } from './index'

/**
 * The move a move line names, and whether it is a Z-Move: a status move used with Z-Power is named
 * `Z-<move>`, a name @pkmn's Dex lacks, and takes off its `Z-` as @pkmn/client reads it. A move
 * that @pkmn's Dex calls a Z-Move is one. `[zeffect]` marks a damaging one only, so Eevee's
 * Extreme Evoboost and the Z-Move that a Z-Sleep Talk calls come with no mark.
 */
function zMoveOf(name: string, zeffect: unknown): { move: string; zMove?: true } {
  const base = name.slice('Z-'.length)
  const status = name.startsWith('Z-') && !Dex.moves.get(name).exists && Dex.moves.get(base).exists
  if (status) return { move: base, zMove: true }
  const zMove = zeffect === true || Boolean(Dex.moves.get(name).isZ)
  return zMove ? { move: name, zMove: true } : { move: name }
}

/**
 * The tier after an effectiveness line's Pokémon, which Champions writes and @pkmn/protocol does
 * not type (#168): 1 for twice or half as effective, 2 for four times or a quarter.
 */
const tierArgOf = (args: readonly unknown[]): unknown => args[2]

/** Tier 2 as a field to spread into the event; tier 1 and a line with none give no field. */
const tierOf = (args: readonly unknown[]): { tier?: EffectivenessTier } =>
  tierArgOf(args) === '2' ? { tier: 2 } : {}

/** The tiers an effectiveness line shows: none, 1 and 2. */
const KNOWN_TIERS: ReadonlySet<string> = new Set(['', '1', '2'])

/** Why an effectiveness line's tier cannot show: one that is neither absent, 1 nor 2. */
function unknownTierOf(args: readonly unknown[]): string | undefined {
  const tier = tierArgOf(args)
  return typeof tier !== 'string' || KNOWN_TIERS.has(tier)
    ? undefined
    : effectivenessTierDetail(tier)
}

/**
 * Whom a spread move hits, as a field to spread into its event: `[spread] p2a,p2b` names the slots,
 * and a bare `[spread]` none.
 */
function spreadOf(
  { spread }: { readonly spread?: string | true | undefined },
  battle: Battle,
  at: number,
): { spread?: readonly PlacedRef[] } {
  if (spread === undefined) return {}
  const slots = spread === true ? [] : spread.split(',')
  const active = bySide(battle, (side) => side.active)
  return { spread: slots.map((slot) => refStandingIn(battle, active, slot, at)) }
}

/** Whether `pokemon` can have Prankster: by the ability the client knows, else by its species. */
function canHavePrankster(pokemon: Pokemon | undefined, battle: Battle): boolean {
  if (pokemon === undefined) return false
  const known = pokemon.ability || pokemon.baseAbility
  const species = battle.gen.species.get(pokemon.speciesForme)
  const abilities: readonly string[] = known ? [known] : Object.values(species?.abilities ?? {})
  return abilities.some((ability) => toID(ability) === 'prankster')
}

/**
 * Whether Prankster caused the immunity (#228). Since Gen 7 a Dark Pokémon is immune to a foe's
 * status move that Prankster raised, and the line is a bare `-immune`.
 */
function byPrankster({ line, args: [, ident, effect], ...input }: RuleInput<'|-immune|'>): boolean {
  const { kwArgs, battle, before } = input
  const { mover } = before
  if (effect || kwArgs.from || kwArgs.ohko || battle.gen.num < 7 || !mover) return false
  const target = pokemonOf(battle, ident, line)
  if (mover.side === refOf(battle, ident, line).side) return false
  const raised = Dex.moves.get(mover.move).category === 'Status' && target.types.includes('Dark')
  return raised && canHavePrankster(mover.pokemon, battle)
}

function immune(input: RuleInput<'|-immune|'>) {
  const { line, args, kwArgs, battle } = input
  const [, who, effect] = args
  const event = {
    kind: 'immune',
    line,
    who: refOf(battle, who, line),
    ...(effect ? { effect: effectOf(effect) } : {}),
    ...flagsOf(kwArgs, ['ohko']),
    ...causeOf(kwArgs, battle, line),
    ...(byPrankster(input) ? ({ prankster: true } as const) : {}),
  } as const
  return [event]
}

const zPowerRule = (kind: 'zPower' | 'zBroken') => ({
  arity: 1,
  reads: [],
  build: ({ line, args: [, who], battle }: RuleInput<'|-zpower|' | '|-zbroken|'>) => [
    { kind, line, who: refOf(battle, who, line) } as const,
  ],
})

export const MOVE_RULES = {
  '|move|': {
    arity: 3,
    reads: ['from', 'anim', 'miss', 'still', 'notarget', 'zeffect', 'spread'],
    build: ({ line, args: [, user, move, target], kwArgs, battle }) => {
      const ref = targetOf(battle, target, line)
      const { move: name, ...zMove } = zMoveOf(move, kwArgs.zeffect)
      return [
        {
          kind: 'move',
          line,
          user: refOf(battle, user, line),
          move: name,
          ...(ref ? { target: ref } : {}),
          ...spreadOf(kwArgs, battle, line),
          ...(kwArgs.from ? { calledBy: effectOf(kwArgs.from) } : {}),
          ...(kwArgs.anim ? { anim: kwArgs.anim } : {}),
          ...flagsOf(kwArgs, ['miss', 'still', 'notarget']),
          ...zMove,
        },
      ]
    },
  },
  '|-zpower|': zPowerRule('zPower'),
  '|-zbroken|': zPowerRule('zBroken'),
  '|-prepare|': {
    arity: 3,
    reads: [],
    build: ({ line, args: [, user, move, target], battle }) => {
      const ref = targetOf(battle, target, line)
      return [
        {
          kind: 'prepare',
          line,
          user: refOf(battle, user, line),
          move,
          ...(ref ? { target: ref } : {}),
        },
      ]
    },
  },
  '|-anim|': {
    arity: 3,
    reads: ['miss', 'notarget', 'spread'],
    build: ({ line, args: [, user, move, target], kwArgs, battle }) => {
      const ref = targetOf(battle, target, line)
      return [
        {
          kind: 'anim',
          line,
          user: refOf(battle, user, line),
          move,
          ...(ref ? { target: ref } : {}),
          ...spreadOf(kwArgs, battle, line),
          ...flagsOf(kwArgs, ['miss', 'notarget']),
        },
      ]
    },
  },
  '|cant|': {
    arity: 3,
    reads: [],
    build: ({ line, args: [, who, reason, move], battle }) => [
      {
        kind: 'cant',
        line,
        who: refOf(battle, who, line),
        reason: effectOf(reason),
        ...(move ? { move } : {}),
      },
    ],
  },
  '|-miss|': {
    arity: 2,
    reads: [],
    build: ({ line, args: [, user, target], battle }) => {
      const ref = refIfAny(battle, target, line)
      return [
        { kind: 'miss', line, user: refOf(battle, user, line), ...(ref ? { target: ref } : {}) },
      ]
    },
  },
  '|-ohko|': { arity: 0, reads: [], build: ({ line }) => [{ kind: 'ohko', line }] },
  // Gen 1 logs it without the user.
  '|-notarget|': {
    arity: 1,
    reads: [],
    build: ({ line, args: [, ident], battle }) => {
      const who = refIfAny(battle, ident, line)
      return [{ kind: 'noTarget', line, ...(who ? { who } : {}) }]
    },
  },
  '|-fail|': {
    arity: 3,
    reads: ['from', 'of', 'weak'],
    build: ({ line, args: [, who, effect, stat], kwArgs, battle }) => [
      {
        kind: 'fail',
        line,
        who: refOf(battle, who, line),
        ...(effect ? { effect: effectOf(effect) } : {}),
        ...(stat ? { stat } : {}),
        ...flagsOf(kwArgs, ['weak']),
        ...causeOf(kwArgs, battle, line),
      },
    ],
  },
  '|-immune|': { arity: 2, reads: ['from', 'of', 'ohko'], build: immune },
  '|-block|': {
    arity: 3,
    reads: ['of'],
    build: ({ line, args: [, who, effect, move], kwArgs, battle }) => [
      {
        kind: 'block',
        line,
        who: refOf(battle, who, line),
        effect: effectOf(effect),
        ...(move ? { move } : {}),
        ...causeOf(kwArgs, battle, line),
      },
    ],
  },
  '|-crit|': {
    arity: 1,
    reads: [],
    build: ({ line, args: [, who], battle }) => [
      { kind: 'crit', line, who: refOf(battle, who, line) },
    ],
  },
  '|-supereffective|': {
    arity: 2,
    reads: [],
    unsupported: ({ args }) => unknownTierOf(args),
    build: ({ line, args, battle }) => [
      {
        kind: 'effectiveness',
        line,
        who: refOf(battle, args[1], line),
        effectiveness: 'super',
        ...tierOf(args),
      },
    ],
  },
  '|-resisted|': {
    arity: 2,
    reads: [],
    unsupported: ({ args }) => unknownTierOf(args),
    build: ({ line, args, battle }) => [
      {
        kind: 'effectiveness',
        line,
        who: refOf(battle, args[1], line),
        effectiveness: 'resisted',
        ...tierOf(args),
      },
    ],
  },
  '|-hitcount|': {
    arity: 2,
    reads: [],
    build: ({ line, args: [, who, hits], battle }) => [
      { kind: 'hitCount', line, who: refOf(battle, who, line), hits: numberOf(hits, line) },
    ],
  },
} satisfies Rules
