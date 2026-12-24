// The message from the viewer to its worker (#35); the worker answers with the run's reports
// (game-run.ts). The page sends one start message to a fresh worker; after it, frames and progress go through the shared buffers of
// protocol.ts, since AgbMain never returns and the worker reads no further message.
import type { GameStart } from './game-run'
import { type RunBuffers, writeOpening } from './protocol'
import type { Built, Picked } from './run'

/** The page's one message to a fresh worker; the page's own thread starts from the same (#248). */
export interface StartMessage extends GameStart {
  readonly type: 'start'
}

/**
 * The start message of a run: the module and its slot, the stream, and the buffers; a pick that
 * carries a live channel (#193) hands it to the worker among them. A jump's opening (#217) goes
 * into the control words here, before the worker reads them.
 */
export function startMessage(
  { module, slot }: Built,
  { stream, live, opening = 0 }: Picked,
  buffers: RunBuffers,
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
