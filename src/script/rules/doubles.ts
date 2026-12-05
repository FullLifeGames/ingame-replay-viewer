// Rules for the lines that only a double logs (#157): two allies that change places, and the
// Pledge moves of two allies that become one.

import type { Battle } from '@pkmn/client'

import { causeOf, refOf, refStandingIn } from '../refs'
import type { PlacedRef } from '../types'
import type { RuleInput, Rules } from './index'

/** Why a single has none of these lines. */
const singleHasNone = ({ battle }: { readonly battle: Battle }): string | undefined =>
  battle.gameType === 'doubles' ? undefined : 'a side of a single has one position'

/** The Pokémon a swap line names and its ally, as they stood before it: the client has moved them. */
function swapped({
  line,
  args: [, ident],
  battle,
  before,
}: RuleInput<'|swap|'>): Record<'who' | 'ally', PlacedRef> {
  const player = ident.slice(0, 2)
  const left = refStandingIn(battle, before.active, `${player}a`, line)
  const right = refStandingIn(battle, before.active, `${player}b`, line)
  return ident.charAt(2) === 'a' ? { who: left, ally: right } : { who: right, ally: left }
}

export const DOUBLES_RULES = {
  '|swap|': {
    arity: 2,
    reads: ['from'],
    unsupported: singleHasNone,
    build: (input) => {
      const { line, kwArgs, battle } = input
      return [{ kind: 'swap', line, ...swapped(input), ...causeOf(kwArgs, battle, line) }]
    },
  },
  '|-waiting|': {
    arity: 2,
    reads: [],
    unsupported: singleHasNone,
    build: ({ line, args: [, who, ally], battle }) => [
      { kind: 'waiting', line, who: refOf(battle, who, line), ally: refOf(battle, ally, line) },
    ],
  },
  '|-combine|': {
    arity: 0,
    reads: [],
    unsupported: singleHasNone,
    build: ({ line }) => [{ kind: 'combine', line }],
  },
} satisfies Rules
