// The avatar of the far trainer (#161), which picks its class in Black 2. A player who reconnects
// may have a `|player|` line that names none, so the last avatar the side named counts
// (src/script/avatar-names.ts), as in the Gen 3 backend. The near trainer's class does not show in
// a battle.
import { lastAvatar } from '../../script/avatar-names.ts'
import { avatarClassDetail } from '../../script/details-team.ts'
import type { BattleScript } from '../../script/events.ts'
import { avatarClass, classTitle, FALLBACK_CLASS, type Roster } from '../trainer-class.ts'
import type { Gen5Fallback } from './fallbacks.ts'

/** The class the far trainer keeps, in words: `TRAINER_CLASS_YOUNGSTER` as "Youngster". A row
 * names it, never the avatar's ID, which a visitor does not know. */
const STAND_IN = avatarClassDetail(classTitle(FALLBACK_CLASS))

export interface FarAvatar {
  readonly avatar: string | undefined
  /** The row of an avatar that finds no class; none for a side that names no avatar. */
  readonly fallbacks: readonly Gen5Fallback[]
}

/** The last avatar the far side names in `script`. */
export function farAvatar(script: BattleScript, roster: Roster): FarAvatar {
  const named = lastAvatar(script.events, 'far')
  if (named === undefined) return { avatar: undefined, fallbacks: [] }
  const { line, avatar } = named
  if (avatarClass(roster, avatar) !== undefined) return { avatar, fallbacks: [] }
  return { avatar, fallbacks: [{ line, kind: 'avatar', detail: STAND_IN }] }
}
