// The avatar of the far trainer (#161), which picks its class in Black 2. A player who reconnects
// may have a `|player|` line that names none, so the last avatar the side named counts, as in the
// Gen 3 backend (src/gen3/translate/intro.ts). The near trainer's class does not show in a battle.
import type { BattleScript } from '../../script/events.ts'
import type { Bw2Numbers } from '../bw2-numbers.ts'
import { spelledClass } from '../trainer-class.ts'
import type { Gen5Fallback } from './fallbacks.ts'

export interface FarAvatar {
  readonly avatar: string | undefined
  /** The row of an avatar that spells no class; none for a side that names no avatar. */
  readonly fallbacks: readonly Gen5Fallback[]
}

/** The last avatar the far side names in `script`. */
export function farAvatar(
  script: BattleScript,
  classes: Bw2Numbers['entry']['trainerClasses'],
): FarAvatar {
  const named = script.events
    .filter((event) => event.kind === 'player')
    .findLast((event) => event.side === 'far' && event.avatar !== undefined)
  if (named?.avatar === undefined) return { avatar: undefined, fallbacks: [] }
  const { line, avatar } = named
  if (spelledClass(classes, avatar) !== undefined) return { avatar, fallbacks: [] }
  const detail = `no trainer class in the game matches "${avatar}"`
  return { avatar, fallbacks: [{ line, kind: 'avatar', detail }] }
}
