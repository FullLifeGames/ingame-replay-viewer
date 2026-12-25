// The stream's gimmicks (CHOOSE) under the words that Showdown takes, and a Z-Crystal as the
// expansion numbers it (#252).
import type { Gimmick } from '../live/answer'
import type { ChooseOperands } from './stream/choose'
import { itemOf } from './tables/lookup'

type Kind = ChooseOperands['gimmick']

export const GIMMICK_WORDS: Readonly<Record<Kind, Gimmick | undefined>> = {
  none: undefined,
  mega: 'mega',
  ultraBurst: 'ultra',
  zMove: 'zmove',
  dynamax: 'max',
  tera: 'terastallize',
}

const KINDS = new Map(
  (Object.keys(GIMMICK_WORDS) as Kind[]).map((kind) => [GIMMICK_WORDS[kind], kind]),
)

/** The stream's kind for Showdown's word; `none` for no word. */
export const gimmickKind = (word: Gimmick | undefined): Kind => KINDS.get(word) ?? 'none'

/** The expansion's item for the Z-Crystal `item`, as a request names it; undefined for one that
 * the expansion lacks. */
export function crystalOf(item: string): number | undefined {
  const { number } = itemOf(item)
  return number === 0 ? undefined : number
}
