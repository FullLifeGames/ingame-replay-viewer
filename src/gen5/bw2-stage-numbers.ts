// The places of the battle view's 3D stage that the hide of the pale disc in Pokéstar Studios'
// film sets reads (#182), from pokebw2 by scripts/gen5-bw2-stage.ts into the key `stage` of
// build/gen5/bw2.json. Bw2Numbers in bw2-numbers.ts holds it.
import type { Bw2Symbol, StructLayout } from './bw2-numbers.ts'

/** The structs on the way from sBtlvEffect to a ground's scale, by pokebw2's names. */
type StageStruct = 'BtlvEffect' | 'BtlvStage' | 'SRTMatrix'

/** The stage's places: the effect work's root symbol, the layouts along the chain (BtlvEffect up
 * to `stage`, BtlvStage up to `srt`, a whole SRTMatrix), and the fixed-point one that
 * BtlvStage_Create gives a single's grounds as their scale. */
export interface StageNumbers {
  effect: Bw2Symbol
  layouts: Record<StageStruct, StructLayout>
  constants: Record<'FX32_ONE', number>
}
