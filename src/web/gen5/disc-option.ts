// The Gen 5 page's option to hide the pale disc under the Pokémon in a film set (#182). The page
// keeps the choice in the browser's localStorage under one key, and each start of a replay or a
// live battle reads it, so a change takes hold from the next start (J3 a). The disc stays drawn
// unless the visitor asked to hide it. A browser that refuses its storage keeps the choice for as
// long as the page stays open (kept-option.ts).
import type { EntryOptions } from '../../gen5/replay-run.ts'
import { type KeptOption, keptOption, type OptionStore } from './kept-option.ts'

export type { OptionStore }

/** What a film set shows under the Pokémon: the disc hidden, or drawn as the game draws it. */
export type DiscChoice = NonNullable<EntryOptions['disc']>

/** The one key the page stores the option under. */
export const DISC_KEY = 'irv-gen5-disc'

/** The checkbox as the option wires it. */
export interface DiscBox {
  checked: boolean
  addEventListener(type: 'change', listener: () => void): void
}

/** The choice as each start reads it. */
export type DiscOption = KeptOption<DiscChoice>

/** The option over `store`, a function since reading localStorage itself may throw. */
export const discOption = (store: () => OptionStore): DiscOption =>
  keptOption<DiscChoice>(store, {
    key: DISC_KEY,
    parse: (text) => (text === 'hidden' ? 'hidden' : 'shown'),
    text: (disc) => disc,
  })

/** Ticks `box` from the stored choice and stores each change of it. */
export function wireDiscBox(box: DiscBox | null, option: DiscOption): void {
  if (box === null) return
  box.checked = option.read() === 'hidden'
  box.addEventListener('change', () => {
    option.set(box.checked ? 'hidden' : 'shown')
  })
}
