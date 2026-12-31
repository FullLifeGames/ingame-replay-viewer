// The scenery that the player chose for Black 2 (#273), kept in the browser for the next battle: a
// background's name of the set, or nothing for "As the battle gives it", which leaves the pick to
// the battle's format and ID (../../gen5/background.ts). A name that the set no longer holds counts
// as nothing.
import { BACKGROUNDS, type BackgroundName } from '../../gen5/background.ts'
import { type KeptOption, keptOption, type OptionStore } from './kept-option.ts'

/** The one key the page stores the choice under. */
export const SCENERY_KEY = 'irv-gen5-scenery'

/** The chosen background, or undefined for the battle's own. */
export type SceneryOption = KeptOption<BackgroundName | undefined>

const nameIn = (text: string | null): BackgroundName | undefined =>
  BACKGROUNDS.find((name) => name === text)

/** The option over `store`, a function since reading localStorage itself may throw. */
export const sceneryOption = (store: () => OptionStore): SceneryOption =>
  keptOption(store, { key: SCENERY_KEY, parse: nameIn, text: (name) => name ?? '' })
