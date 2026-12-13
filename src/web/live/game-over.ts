// When the game of the Emerald page has nothing more to play (#194): its END ran, the worker
// failed, or the interpreter refused a part and stopped on its refusal screen. The channel
// (run-channel.ts) and the keys (emerald-keys.ts) both ask here.
import { readStatus } from '../wasm/protocol'
import type { Run } from '../wasm/run'

/** The status line when the interpreter refused a part of the battle. */
export const REFUSED_LINE =
  'The game stopped: it refused part of your battle. Press Join my battle to start again.'

/** Whether the run ended: finished, failed, or stopped by the interpreter's refusal. */
export function gameOver(run: Run): boolean {
  const { finished, error } = readStatus(run.control)
  return run.failure !== undefined || finished || error !== 0
}
