// The words a page shows a visitor for a replay link or a replay file that did not work (#59,
// #220): the Emerald pages take them through visitor.ts and the Gen 5 page as they are.
import { FetchError } from './fetch.ts'
import { SLOT_LONGEST } from './fill-line.ts'
import { EXAMPLE_ID, REPLAY_HOST, ReplayInputError } from './replay-input.ts'
import { type FileSizeError, LARGEST_FILE_MB } from './replay-source.ts'
import { clip } from './report-link.ts'

export const LINK_WORDS = {
  linkInput: `"Replay link or ID" takes a replay ID such as ${EXAMPLE_ID}, or a link to a replay on ${REPLAY_HOST}.`,
  linkReplay: 'Showdown sent no replay for this link. Check the link and try again.',
  showdownMissing: 'Showdown has no replay with this ID.',
  showdownUnreachable: `The page could not reach ${REPLAY_HOST}. Check your connection and try again.`,
  showdownRefused: 'Showdown could not send this replay ({status}). Try again later.',
} as const

export const FILE_WORDS = {
  fileReplay:
    'This file holds no Showdown replay. The viewer reads a replay saved with "Download replay", ' +
    "a saved replay page, a battle log, or a replay's JSON file.",
  fileUnread: 'The page could not read this file. Pick or drop one replay file, not a folder.',
  fileTooLarge:
    '{file} holds {size} MB, and the viewer reads replay files up to {largest} MB. Pick the replay file you saved from Showdown.',
} as const

/** The values of `fileTooLarge`'s slots. */
export const fileTooLargeValues = ({ fileName, megabytes }: FileSizeError) => ({
  file: clip(fileName, SLOT_LONGEST),
  size: megabytes,
  largest: String(LARGEST_FILE_MB),
})

/** True for a URL on Showdown's replay host. */
export const isShowdown = (url: string): boolean =>
  URL.canParse(url) && new URL(url).hostname === REPLAY_HOST

/** Which line a failed request to Showdown gets. */
export function showdownLine(status: number | undefined): keyof typeof LINK_WORDS {
  if (status === undefined) return 'showdownUnreachable'
  if (status === 404) return 'showdownMissing'
  // Showdown answered 2xx with text that is no JSON.
  if (status >= 200 && status < 300) return 'linkReplay'
  return 'showdownRefused'
}

/** The line for a link that names no replay or a request to Showdown that failed. */
export function linkFailureLine(error: unknown): string | undefined {
  if (error instanceof ReplayInputError) return LINK_WORDS.linkInput
  if (!(error instanceof FetchError) || !isShowdown(error.url)) return undefined
  return LINK_WORDS[showdownLine(error.status)].replace('{status}', String(error.status))
}
