// Rules for the lines that frame a battle: the intro, turns, text and the result.

import { isNamedPlayer } from '../drops'
import { ScriptError } from '../errors'
import { numberOf, sideOf } from '../refs'
import type { Side } from '../types'
import type { Rules } from './index'

const SIDES: readonly Side[] = ['near', 'far']

/** The rating of a player line: a plain whole number above 0, or none. */
function ratingOf(field: string | number | undefined): number | undefined {
  const text = String(field ?? '')
  const rating = Number(text)
  return /^[1-9]\d*$/.test(text) && Number.isSafeInteger(rating) ? rating : undefined
}

export const BATTLE_RULES = {
  '|player|': {
    arity: 4,
    reads: [],
    build: ({ line, args, battle }) => {
      // dropReasonOf drops a player line without a name before any rule sees it.
      if (!isNamedPlayer(args)) {
        throw new ScriptError(line, 'a player line without a name reached its rule')
      }
      const [, player, name, avatar, rating] = args
      const whole = ratingOf(rating)
      return [
        {
          kind: 'player',
          line,
          side: sideOf(battle, player, line),
          name,
          ...(avatar ? { avatar } : {}),
          ...(whole === undefined ? {} : { rating: whole }),
        },
      ]
    },
  },
  '|teamsize|': {
    arity: 2,
    reads: [],
    build: ({ line, args: [, player, size], battle }) => [
      { kind: 'teamSize', line, side: sideOf(battle, player, line), size: numberOf(size, line) },
    ],
  },
  '|start|': { arity: 0, reads: [], build: ({ line }) => [{ kind: 'battleStart', line }] },
  '|turn|': {
    arity: 1,
    reads: [],
    build: ({ line, args: [, number] }) => [{ kind: 'turn', line, number: numberOf(number, line) }],
  },
  '|-message|': {
    arity: 1,
    reads: [],
    build: ({ line, args: [, text] }) => [{ kind: 'message', line, text }],
  },
  // The server's own line in the battle, such as the turn limit's, reads as `|-message|`.
  '|message|': {
    arity: 1,
    reads: [],
    build: ({ line, args: [, text] }) => [{ kind: 'message', line, text }],
  },
  '|win|': {
    arity: 1,
    reads: [],
    build: ({ line, args: [, name], before: { players } }) => {
      const side = SIDES.find((candidate) => players[candidate] === name)
      return [{ kind: 'win', line, ...(side ? { side } : {}), name }]
    },
  },
  '|tie|': { arity: 0, reads: [], build: ({ line }) => [{ kind: 'tie', line }] },
} satisfies Rules
