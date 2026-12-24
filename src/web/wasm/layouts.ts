// The layouts of the game's own blocks on the page, read from our C headers at build time. The worker
// and the page's own thread (#248) hand them to the run (game-run.ts).
import liveHeader from '../../../rom/gen3/include/replay_live.h?raw'
import header from '../../../rom/gen3/include/replay_progress.h?raw'
import slotHeader from '../../../rom/gen3/include/replay_slot.h?raw'
import readsHeader from '../../../rom/gen3/wasm/include/irv_wasm_read.h?raw'
import { readSlotHeaderLayout } from '../../patch/slot'
import type { GameLayouts } from './game-run'
import { readLiveLayout } from './live'
import { readProgressLayout } from './progress'
import { readReadIds } from './reads'

export const gameLayouts = (): GameLayouts => ({
  progress: readProgressLayout(header),
  live: readLiveLayout(liveHeader),
  reads: readReadIds(readsHeader),
  slot: readSlotHeaderLayout(slotHeader),
})
