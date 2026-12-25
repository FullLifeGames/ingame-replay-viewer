// What a host reads of the battle through the module's own functions (#194): a party's Pokémon,
// which lie encrypted in memory, where each stands, and the outcome. The ids come from the module's header
// (rom/gen3/wasm/include/irv_wasm_read.h). A host calls them from its frame hook, while the game
// waits for the next frame. DOM-free, as live.ts.
import { SIDE } from '../../gen3/stream/format.ts'
import { readNumberDefine, readNumberDefines } from './defines.ts'
import type { GameModule } from './game.ts'

const HEADER = 'irv_wasm_read.h'
const MON_VALUES = ['species', 'hp', 'maxHp', 'status', 'level'] as const
/** The outcomes, by the names of the header's defines. */
export const OUTCOMES = ['none', 'nearWon', 'farWon', 'tie'] as const

type MonValue = (typeof MON_VALUES)[number]
export type Outcome = (typeof OUTCOMES)[number]

export interface ReadIds {
  what: Record<MonValue, number>
  /** The module's answer to a side, a slot, a value or a position there is none of. */
  refused: number
  outcomes: Record<Outcome, number>
}

export function readReadIds(headerText: string): ReadIds {
  return {
    what: readNumberDefines(headerText, HEADER, 'IRV_WASM_READ', MON_VALUES),
    refused: readNumberDefine(headerText, HEADER, 'IRV_WASM_READ_REFUSED'),
    outcomes: readNumberDefines(headerText, HEADER, 'IRV_WASM_OUTCOME', OUTCOMES),
  }
}

/**
 * The Pokémon at `slot` (0 to 5) of a side's party as the game holds it: its species number, 0 for
 * an empty place, and the game's status word, 0 for none.
 */
export function readMon(
  game: Pick<GameModule, '_IrvWasm_PartyValue'>,
  ids: ReadIds,
  side: keyof typeof SIDE,
  slot: number,
): Record<MonValue, number> {
  const entries = MON_VALUES.map((name) => {
    // WebAssembly hands a u32 over as a signed number.
    const value = game._IrvWasm_PartyValue(SIDE[side], slot, ids.what[name]) >>> 0
    if (value === ids.refused) {
      throw new Error(
        `the module refuses the ${name} of the ${side} side’s Pokémon ${String(slot)}`,
      )
    }
    return [name, value]
  })
  return Object.fromEntries(entries) as Record<MonValue, number>
}

/**
 * The party slot of the Pokémon at `position`, a `POSITION` of the stream, or undefined where none
 * stands: past a single's two positions, or where the Pokémon has fainted. A Pokémon that left for
 * one the player has yet to pick still counts, as it does in Showdown's request.
 */
export function readSlotAt(
  game: Pick<GameModule, '_IrvWasm_SlotAt'>,
  ids: ReadIds,
  position: number,
): number | undefined {
  const slot = game._IrvWasm_SlotAt(position) >>> 0
  return slot === ids.refused ? undefined : slot
}

/** The battle's outcome: `none` until END has set it. */
export function readOutcome(game: Pick<GameModule, '_IrvWasm_Outcome'>, ids: ReadIds): Outcome {
  const value = game._IrvWasm_Outcome()
  const name = OUTCOMES.find((outcome) => ids.outcomes[outcome] === value)
  if (name === undefined) throw new Error(`the module’s outcome ${String(value)} has no name`)
  return name
}
