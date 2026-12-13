// Whether the page costs the game's sound a dry spell at each wrong file a visitor picks during a
// run (#165, #201). A machine under load opens gaps in the sound by itself, so one count before and
// one after a pick say nothing about the pick. The browser test measures pairs: a stretch with a
// pick and one of the same length without (e2e/wasm-late-dump.spec.ts). If the pick costs nothing,
// the two stretches of a pair are alike, and the toss of a coin decides which of them had the more
// spells. This verdict tosses every pair both ways and counts how many of the outcomes favour the
// picks at least as much as the measured one. A stretch with a burst of spells is still one toss.
import type { SoundVerdict } from './web-pace.ts'

/** The dry spells of a pair's two stretches. */
export interface SpellPair {
  readonly pick: number
  readonly control: number
}

/** The share of chance outcomes below which the picks cost spells: one run in a hundred. */
const CHANCE = 0.01

/** The pairs a run needs: with fewer than seven, no outcome is rarer than CHANCE. */
const FEWEST_PAIRS = 7

/** How many of the 2^n outcomes of tossing `gaps` both ways reach `sum`. */
function outcomesFrom(gaps: readonly number[], sum: number): number {
  const [gap, ...rest] = gaps
  if (gap === undefined) return sum <= 0 ? 1 : 0
  return outcomesFrom(rest, sum - gap) + outcomesFrom(rest, sum + gap)
}

const total = (counts: readonly number[]) => counts.reduce((sum, count) => sum + count, 0)

/** The verdict on the dry spells of `pairs`. */
export function judgeSpellPairs(pairs: readonly SpellPair[]): SoundVerdict {
  const gaps = pairs.map(({ pick, control }) => pick - control)
  const chance = outcomesFrom(gaps, total(gaps)) / 2 ** gaps.length
  const each = pairs.map(({ pick, control }) => `${String(pick)}:${String(control)}`).join(' ')
  const picks = total(pairs.map(({ pick }) => pick))
  const controls = total(pairs.map(({ control }) => control))
  const line =
    `dry spells: ${String(picks)} with a pick, ${String(controls)} without, by pair ${each}; ` +
    `chance alone does this in ${(chance * 100).toFixed(1)} % of runs`
  if (pairs.length < FEWEST_PAIRS) {
    return { passes: false, line: `${line}; ${String(pairs.length)} pairs are too few to judge` }
  }
  return { passes: chance >= CHANCE, line }
}
