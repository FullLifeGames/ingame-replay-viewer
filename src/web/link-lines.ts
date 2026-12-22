// The words a page shows a visitor for a replay link that did not work (#59, #220): the Emerald
// pages take them through visitor.ts and the Gen 5 page as they are.
import { FetchError } from './fetch.ts'
import { EXAMPLE_ID, REPLAY_HOST, ReplayInputError } from './replay-input.ts'

export const LINK_WORDS = {
  linkInput: `"Replay link or ID" takes a replay ID such as ${EXAMPLE_ID}, or a link to a replay on ${REPLAY_HOST}.`,
  linkReplay: 'Showdown sent no replay for this link. Check the link and try again.',
  showdownMissing: 'Showdown has no replay with this ID.',
  showdownUnreachable: `The page could not reach ${REPLAY_HOST}. Check your connection and try again.`,
  showdownRefused: 'Showdown could not send this replay ({status}). Try again later.',
} as const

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
