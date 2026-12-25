// The stream's gimmicks (CHOOSE) under the words that Showdown takes (#252).
import type { Gimmick } from '../live/answer'
import type { ChooseOperands } from './stream/choose'

export const GIMMICK_WORDS: Readonly<Record<ChooseOperands['gimmick'], Gimmick | undefined>> = {
  none: undefined,
  mega: 'mega',
  ultraBurst: 'ultra',
  zMove: 'zmove',
  dynamax: 'max',
  tera: 'terastallize',
}
