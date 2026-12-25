// The check of a game file's header, for a picked file (main.ts) and a kept one (room-kept.ts).
import { checkBlack2, HEADER_SIZE } from '../../gen5/nds-header.ts'

/** The header's bytes of `file`, and whether they are Black 2's. */
export async function dumpHeader(file: File) {
  const bytes = new Uint8Array(await file.slice(0, HEADER_SIZE).arrayBuffer())
  return { bytes, check: checkBlack2(bytes) }
}
