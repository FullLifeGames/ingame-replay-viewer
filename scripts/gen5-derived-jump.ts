// The row of the jump's steps (#223) in the derivations' table (scripts/gen5-derived-table.ts): a
// catch-up of one hiding of the message window, so the plan holds the guard, the skip switched on
// and the handoff with the procedure and the mute written back.
import { ADAPTER_NUMBERS } from '../src/gen5/adapter.fixtures.ts'
import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures.ts'
import type { SkipNumbers } from '../src/gen5/bw2-skip-numbers.ts'
import type { AdapterNumbers, Bw2Numbers, ServerCmdTable } from '../src/gen5/bw2-numbers.ts'
import { jumpSteps } from '../src/gen5/jump-run.ts'
import { SKIP } from '../src/gen5/jump.fixtures.ts'
import type { MacroStep } from '../src/gen5/macro.ts'
import type { Derivation } from './gen5-derived-table.ts'

/** The adapter's and the client's addresses; ours on both sides. */
const ADAPTER_AT = 0x02134000
const CLIENT_AT = 0x0213c000

function jumpParts(
  skip: SkipNumbers,
  table: ServerCmdTable & Pick<Bw2Numbers, 'effects'>,
  adapterNumbers: AdapterNumbers,
): MacroStep[] {
  const hideWindow = table.effects.hideWindow
  const commands = [{ command: 'SC_HIDE_MSG_WINDOW', args: [hideWindow] }]
  const jump = { blocks: [{ name: 'j1', lines: [], commands }], from: 1 }
  const setup = { adapterNumbers, table, adapter: ADAPTER_AT, skip, client: CLIENT_AT, hideWindow }
  return jumpSteps({ blocks: [] }, jump, setup)
}

export const JUMP_ROW: Derivation = {
  name: 'jumpSteps(SKIP)',
  functions: ['src/gen5/jump-run.ts jumpSteps'],
  ours: () => jumpParts(SKIP, REPLAY_NUMBERS, ADAPTER_NUMBERS),
  real: (numbers) => jumpParts(numbers.skip, numbers, numbers),
}
