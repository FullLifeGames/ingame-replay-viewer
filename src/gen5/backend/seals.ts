// Whose Imprison stands in Black 2's client (#226). The field effect hangs on its users
// (dependPokes of pokebw2's src/battle/btl_field.c): SC_OP_ADD_FIELD_EFFECT sets it with the first,
// SC_OP_ADD_FIELD_EFFECT_DEPEND_MON adds another one, and
// SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON takes one off. The effect stays while one of them is left
// (BtlField_RemoveDependPoke), and ends with the last. The writer keeps them by mon ID, so a
// Zoroark that sealed in a disguise is the same Pokémon after it. A user that transformed knows its
// target's moves, and the client copies the moves it holds for that target, which can be fewer or
// others than Showdown's (transform.ts): its seal goes, so that the menu bars no move that Showdown
// offers. Pure.
import type { ScriptEvent } from '../../script/events.ts'
import { isGone, type ServerCommand } from '../server-cmd.ts'
import { effectId } from './names.ts'
import type { EventOf } from './rules.ts'

/** Whether `event` is the start of Imprison, which names its user. */
export const isSeal = (event: ScriptEvent): event is EventOf<'effectStart'> =>
  event.kind === 'effectStart' && effectId('move', event.effect.name) === 'imprison'

/** SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON for the Pokémon `monId`. */
export const unsealed = (monId: number): ServerCommand => ({
  command: 'SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON',
  args: [monId],
})

/** The users of Imprison, by mon ID. */
export interface Seals {
  /** Whether the Imprison of `monId` stands in the client. */
  has(monId: number): boolean
  /** Whether any Imprison stands in the client. */
  any(): boolean
  /** Whether `monId` transformed since it came in. */
  isCopy(monId: number): boolean
  /** Every Pokémon whose Imprison stands in the log, one that transformed among them. */
  logged(): readonly number[]
  /** Follows an event of the Pokémon `monId`: its Imprison or its Transform. */
  follow(event: ScriptEvent, monId: number): void
  /** Follows the commands that one event writes. */
  sent(commands: readonly ServerCommand[]): void
}

/** The seals at the battle's start: none. */
export function imprisonSeals(): Seals {
  const logged = new Set<number>()
  const client = new Set<number>()
  const copies = new Set<number>()
  return {
    has: (monId) => client.has(monId),
    any: () => client.size > 0,
    isCopy: (monId) => copies.has(monId),
    logged: () => [...logged],
    follow(event, monId) {
      if (event.kind === 'transform') copies.add(monId)
      if (!isSeal(event)) return
      logged.add(monId)
      if (!copies.has(monId)) client.add(monId)
    },
    sent(commands) {
      for (const sent of commands) {
        const [monId = NaN] = sent.args
        if (sent.command === 'SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON') client.delete(monId)
        if (!isGone(sent)) continue
        logged.delete(monId)
        copies.delete(monId)
      }
    },
  }
}
