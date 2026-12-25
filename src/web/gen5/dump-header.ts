// The check of a game file's header, for a picked file (main.ts) and a kept one (in-room.ts).
import { checkBlack2, HEADER_SIZE } from '../../gen5/nds-header.ts'

/** The header's bytes of `file`, and whether they are Black 2's. */
export async function dumpHeader(file: File) {
  const bytes = new Uint8Array(await file.slice(0, HEADER_SIZE).arrayBuffer())
  return { bytes, check: checkBlack2(bytes) }
}

/** The check of a picked file's header, for a kept one. */
export async function isBlack2(file: File): Promise<boolean> {
  return (await dumpHeader(file)).check.ok
}
