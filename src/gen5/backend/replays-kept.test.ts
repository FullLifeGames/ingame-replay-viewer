import { describe, expect, it } from 'vitest'

import { REPLAYS, replayScript } from '../../script/testing.ts'
import { crc32 } from '../../patch/crc32.ts'
import { buildGen5Replay, PLAYED_GENS } from './replay.ts'
import { REPLAY_NUMBERS } from './replay.fixtures.ts'

// Scene: live play shares the replay's body (#177), and a replay must play as before: the same
// blocks, parties and fallbacks for every test replay of Gen 1 to 5. Each value is the CRC-32 of the
// replay as JSON on the invented numbers, taken before #177's live build joined the body. A
// fallback counts by its line, kind, event and cause; its detail's words are the details specs'
// (#170 put them in plain words, and these values held on the tree before it). A changed value is
// a fault of the change, not a value to update. A value moves only with an issue that plays new
// events or puts an order or a look right, and its commit names each replay and the sequence that
// moved it (#162, #225).
const KEPT: Readonly<Record<string, number>> = {
  'gen2ou-2718267553': 3655773668,
  'gen3ou-2717564545': 2136207972,
  'gen3ou-2718507084': 490749796,
  'gen3randombattle-2717609379': 128460634,
  'gen4ou-2719079523': 4163702522,
  'gen5ou-2718717830': 468830283,
  'gen5randombattle-2732505880': 2911722981,
  'smogtours-gen1ou-995161': 1971794840,
  'smogtours-gen2ou-993907': 3845493930,
  'smogtours-gen3ou-994052': 1966467428,
  'smogtours-gen3ou-994086': 2328708058,
  'smogtours-gen3ou-994128': 1893113678,
  'smogtours-gen3ou-994141': 3233236268,
  'smogtours-gen3ou-994176': 2995343644,
  'smogtours-gen4ou-690421': 2971188770,
  'smogtours-gen5ou-862240': 2611296965,
  'smogtours-gen5ou-996006': 66429361,
}

/** The CRC-32 of what the replay of `id` plays and where it lists what. */
function crcOf(id: string): number {
  const { blocks, parties, fallbacks } = buildGen5Replay(replayScript(id), REPLAY_NUMBERS, id)
  const places = fallbacks.map((fallback) => ({ ...fallback, detail: undefined }))
  return crc32(new TextEncoder().encode(JSON.stringify({ blocks, parties, fallbacks: places })))
}

describe('the test replays of Gen 1 to 5', () => {
  // Building the seventeen takes about a second alone; the limit stands far above it under load.
  it(
    'play the blocks, the parties and the fallbacks they played before live play',
    { timeout: 30_000 },
    () => {
      const ids = REPLAYS.map(({ id }) => id).filter((id) =>
        PLAYED_GENS.includes(replayScript(id).gen),
      )
      expect(Object.fromEntries(ids.map((id) => [id, crcOf(id)]))).toEqual(KEPT)
    },
  )
})
