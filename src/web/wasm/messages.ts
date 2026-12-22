// The messages between the viewer and its worker (#35). The page sends one start
// message to a fresh worker; after it, frames and progress go through the shared buffers of
// protocol.ts, since AgbMain never returns and the worker reads no further message.
import type { SlotDescription } from '../../patch/slot'
import type { FailedReport } from './failures'
import { type SharedBuffers, writeOpening } from './protocol'
import type { Built, Picked } from './run'

/** The page's one message to a fresh worker. */
export interface StartMessage {
  readonly type: 'start'
  /** The module, compiled by the page from the dump and the patch. */
  readonly module: WebAssembly.Module
  /** The absolute URL of the Emscripten glue, /wasm/irv-emerald.js. */
  readonly glueUrl: string
  readonly stream: Uint8Array
  /** replay-slot.json of the ROM build: the same slot layout as in the module. */
  readonly slot: SlotDescription
  readonly buffers: SharedBuffers
}

/** The worker's messages to the page. Frames and progress go through the shared buffers. */
export type WorkerReport = { readonly type: 'running' } | FailedReport

/**
 * The start message of a run: the module and its slot, the stream, and the buffers; a pick that
 * carries a live channel (#193) hands it to the worker among them. A jump's opening (#217) goes
 * into the control words here, before the worker reads them.
 */
export function startMessage(
  { module, slot }: Built,
  { stream, live, opening = 0 }: Picked,
  buffers: SharedBuffers,
  glueUrl: string,
): StartMessage {
  writeOpening(new Int32Array(buffers.control), opening)
  return {
    type: 'start',
    module,
    glueUrl,
    stream,
    slot,
    buffers: live === undefined ? buffers : { ...buffers, live },
  }
}
