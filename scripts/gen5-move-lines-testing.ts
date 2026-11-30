// An invented move bank for the specs of the move line's label (#142): the rows that the client's
// rule reads, by a rule the spec hands in, with words of the spec's own.
import { Dex } from '@pkmn/dex'

import type { TextNumbers } from '../src/gen5/bw2-numbers.ts'

/** A move's number by its @pkmn name; in Gen 5 the game's move numbers are the dex numbers. */
export const moveNum = (name: string): number => Dex.forGen(5).moves.get(name).num

/** A move bank by `rule`: an empty row for each move but those of `words`, whose rows hold the
 * own line and the foe line under the word the bank names the move by. */
export function moveBankOf(
  rule: TextNumbers['moveMessage'],
  words: Readonly<Record<string, string>>,
): string {
  const rows = new Map(Object.entries(words).map(([move, word]) => [moveNum(move), word]))
  const top = Math.max(...rows.keys())
  return Array.from({ length: (top + 1) * rule.stride }, (_, index) => {
    const word = rows.get(Math.floor(index / rule.stride))
    const variant = index % rule.stride
    if (word !== undefined && variant === rule.own)
      return `Bank0016_Text_Used${word} = Own ${word}.`
    if (word !== undefined && variant === rule.foe) {
      return `Bank0016_Text_FoesUsed${word} = The foe’s {who} used ${word}!`
    }
    return `Bank0016_Text_Empty_${String(index)} = !`
  }).join('\n')
}
