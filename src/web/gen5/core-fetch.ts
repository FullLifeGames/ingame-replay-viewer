// The Gen 5 page's fetch of the emulator's core (#266), before EmulatorJS starts. EmulatorJS asks its
// public CDN for a core that its own request does not get, so the page fetches the core from its own
// server and hands it over as a Blob URL, which EmulatorJS reads without a request that can fail. Where
// the server holds no build of ours, the page takes EmulatorJS's published core from the same server.
import type { PageSettings } from '../../gen5/pacing.ts'
import { type CoreBuilder, coresFor } from '../../gen5/unpacker.ts'

export const NO_CORE =
  'The page could not get the emulator’s core from its server. Load the page again to retry.'

export interface FetchedCore {
  readonly builder: CoreBuilder
  /** The core's file name in EmulatorJS. */
  readonly file: string
  readonly url: string
}

type Fetcher = (path: string) => Promise<Pick<Response, 'ok' | 'blob'>>

/** The first of the settings' cores that the server gives, or the sentence for the page when it
 * gives none. */
export async function fetchCore(
  settings: PageSettings,
  fetcher: Fetcher,
): Promise<FetchedCore | { problem: string }> {
  const { file, tries } = coresFor(settings)
  for (const { builder, path } of tries) {
    try {
      const answer = await fetcher(path)
      if (answer.ok) return { builder, file, url: URL.createObjectURL(await answer.blob()) }
    } catch {
      // The connection dropped: the next core, or the sentence.
    }
  }
  return { problem: NO_CORE }
}
