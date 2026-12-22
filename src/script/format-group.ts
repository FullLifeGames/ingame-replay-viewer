// Which kind of format a battle is (#219), which picks its background. The words come from the
// names of Pokémon Showdown's formats (its config/formats.ts, the part after `[Gen N]`). The
// random ones name the formats whose teams the server generates. A name that holds no word of a
// kind is `other`, the default.
import type { BattleScript } from './events'

export type FormatKind = 'random' | 'doubles' | 'ubers' | 'ou' | 'other'

const RANDOM =
  /\b(random|factory|hackmons cup|challenge cup|broken cup|cap 1v1|super staff bros|chatbats|roster ranch)\b/i

const DOUBLES = /\b(doubles|vgc|2v2)\b/i

/** The tiers that have a kind of their own, in the order they are tried. */
const TIERS: readonly (readonly [FormatKind, RegExp])[] = [
  ['ubers', /\b(ubers|anything goes|ag)\b/i],
  ['ou', /\bou\b/i],
]

/**
 * The first kind that fits: a random battle, a double by the log's game type or the format's name,
 * Ubers, OU, else `other`.
 */
export function formatKind({
  format,
  doubles,
}: Pick<BattleScript, 'format' | 'doubles'>): FormatKind {
  if (RANDOM.test(format)) return 'random'
  if (doubles !== undefined || DOUBLES.test(format)) return 'doubles'
  return TIERS.find(([, words]) => words.test(format))?.[0] ?? 'other'
}
