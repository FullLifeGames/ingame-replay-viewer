// The row of the change of the scenery (#273) in the derivations' table
// (scripts/gen5-derived-table.ts): the writes that put the routine into the client, and each word
// of its order block by its member, so an equal one is named by what it holds.
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { ENTRY, ROUTINE } from '../src/gen5/direct-entry.fixtures.ts'
import { STAGE } from '../src/gen5/disc.fixtures.ts'
import { type ChangeNumbers, scenerySteps } from '../src/gen5/scenery.ts'
import { SCENERY } from '../src/gen5/scenery.fixtures.ts'
import { SCENERY_MEMBERS, type SceneryMember } from '../src/gen5/scenery-order.ts'
import type { Derivation } from './gen5-derived-table.ts'
import { ROOMY_NUMBERS } from './gen5-moment-room.fixtures.ts'

/** The adapter's and the client's addresses; ours on both sides. */
const ADAPTER_AT = 0x02134000
const CLIENT_AT = 0x0213c000

const BLOCK = 'scenery block'

/** The words of the block that our code fixes: the stage and the client's words, clear until the
 * copies fill them, the hour of background.ts, the variant, a flag of 0 or 1, and the pose: whether
 * the change goes quick, its frames, and what the routine keeps meanwhile, clear before. */
const OURS: readonly SceneryMember[] = [
  'stage',
  'savedCmdProc',
  'savedCmdSeq',
  'savedMainSeq',
  'hour',
  'alternateFieldVariant',
  'quick',
  'pose',
  'savedCount',
  'savedPlanes',
  'savedWait',
  'savedPosX',
  'savedPosY',
  'savedPosZ',
  'savedTargetX',
  'savedTargetY',
  'savedTargetZ',
]
const COMPARED = SCENERY_MEMBERS.filter((member) => !OURS.includes(member))

/** The steps of a change to a winter's route, the block's bytes read as its words by member. */
function changeParts(numbers: ChangeNumbers) {
  const [first, ...steps] = scenerySteps(numbers, ROUTINE.scenery, {
    adapter: ADAPTER_AT,
    client: CLIENT_AT,
    style: 'single',
    background: 'route_19_winter',
    disc: 'shown',
  })
  if (first?.kind !== 'write') throw new Error('the change starts with no write')
  const block = first.writes.find(({ field }) => field === BLOCK)
  if (block?.kind !== 'bytes') throw new Error('the change writes no order block')
  const view = new DataView(Uint8Array.from(block.bytes).buffer)
  const words = SCENERY_MEMBERS.map((member, i) => [member, view.getUint32(i * 4, true)] as const)
  return {
    address: block.address,
    words: Object.fromEntries(words),
    writes: first.writes.filter((write) => write !== block),
    steps,
  }
}

export const SCENERY_ROW: Derivation = {
  name: 'scenerySteps(SCENERY)',
  functions: ['src/gen5/scenery.ts scenerySteps'],
  ours: () =>
    changeParts({
      scenery: SCENERY,
      entry: ENTRY,
      stage: STAGE,
      adapter: ROOMY_NUMBERS.adapter,
    }),
  real: (numbers: Bw2Numbers) => changeParts(numbers),
  keys: COMPARED,
}
