// The game's own skip to a chapter of a recorded battle (#223), from pokebw2 by
// scripts/gen5-bw2-skip.ts into the key `skip` of build/gen5/bw2.json. The jump to a turn switches
// the near client to the skip's main procedure and back. Bw2Numbers in bw2-numbers.ts holds it.
import type { Bw2Symbol, EntryFunction, StructLayout } from './bw2-numbers.ts'

/** What a jump to a turn reads and writes of the client and of the battle's effects. */
export interface SkipNumbers {
  /** The client's two main procedures: the normal one and the skip's. Both wait for a command at
   * the start of a block, by the steps the generator has held together. */
  procs: { normal: EntryFunction; skip: EntryFunction }
  /** sBtlvEffect, which points to the effect work. */
  effect: Bw2Symbol
  layouts: {
    /** BtlMainModule up to `clients`, a pointer for each client by its ID. */
    BtlMainModule: StructLayout
    /** BtlClient up to `mainProc`, with `recPlayer.skipTarget` and `recPlayer.skipCount`, which
     * end a skip once they are equal. */
    BtlClient: StructLayout
    /** BtlvEffect up to `muteSE`, the bit that silences the battle's sound effects. */
    BtlvEffect: StructLayout
  }
}
