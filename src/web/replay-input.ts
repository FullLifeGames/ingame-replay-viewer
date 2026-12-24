// A replay the user names in the page (plan "Replay input (v1)"): an ID or a link to
// replay.pokemonshowdown.com, read as the URL of the replay's JSON there, which answers with open
// CORS, and the options of the link, which Showdown's replay page reads too.
import { isReplayId } from '../script/replay-id'
import type { Player } from '../script/types'

/** Input that names no replay on replay.pokemonshowdown.com. */
export class ReplayInputError extends Error {
  override name = 'ReplayInputError'
}

/** Showdown's replay host, which the page asks for a replay's JSON. */
export const REPLAY_HOST = 'replay.pokemonshowdown.com'
/** The replay ID that the page's words and the link field's placeholder show as an example. */
export const EXAMPLE_ID = 'smogtours-gen3ou-994052'
const ASK = `paste a replay ID or a link to ${REPLAY_HOST}`

const SCHEME = /^[a-z][a-z0-9+.-]*:/i

/** The path of a link to a replay, after the host; a link without a scheme reads as https. */
function pathOfLink(text: string): string {
  const link = SCHEME.test(text) ? text : `https://${text}`
  if (!URL.canParse(link)) {
    throw new ReplayInputError(`"${text}" is not a link: ${ASK}`)
  }
  const url = new URL(link)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new ReplayInputError(`${url.protocol} is not a web link: ${ASK}`)
  }
  if (url.hostname !== REPLAY_HOST) {
    throw new ReplayInputError(`${url.hostname} is not ${REPLAY_HOST}: ${ASK}`)
  }
  return url.pathname.slice(1)
}

/** The replay ID in `text`, without the `?p2` or `#...` of a link, a trailing slash or a suffix. */
function idOf(text: string): string {
  const path = text.includes('/') ? pathOfLink(text) : text.replace(/[?#].*$/, '')
  const id = path.replace(/\/$/, '').replace(/\.(?:json|log)$/, '')
  if (!isReplayId(id)) {
    throw new ReplayInputError(
      `"${id}" is not a replay ID: replay IDs look like ${EXAMPLE_ID}; ${ASK}`,
    )
  }
  return id
}

/** What an ID or a link asks for. */
export interface ReplayLink {
  /** The URL of the replay's JSON. */
  readonly url: string
  /** The player on the near side: player 2 for a link with `?p2`. */
  readonly near: Player
  /** The turn of a link with `?turn=` or `?t=` (#217), 1 or more; absent for the start. */
  readonly turn?: number
}

/** The query of an ID or a link: what stands after the first `?` and before any `#`. */
const queryOf = (text: string): URLSearchParams =>
  new URLSearchParams(/^[^?#]*\?([^#]*)/.exec(text)?.[1])

/** The turn in the turn field: a whole number as `Number` reads it, a negative one as 0;
 * undefined for any other text. */
export function turnOfText(text: string): number | undefined {
  const turn = Number(text)
  return text.trim() !== '' && Number.isInteger(turn) ? Math.max(0, turn) : undefined
}

/** A link's turn: `turn`, else `t`, read as Showdown's replay page reads it: its leading digits.
 * A text that starts with no number, and a negative one, is 0. */
function turnOfLink(query: URLSearchParams): number {
  const text = [query.get('turn'), query.get('t')].find(Boolean)
  return Math.max(0, Number.parseInt(text ?? '', 10) || 0)
}

export function replayLink(input: string): ReplayLink {
  const text = input.trim()
  if (text === '') {
    throw new ReplayInputError(`No replay given: ${ASK}`)
  }
  const url = `https://${REPLAY_HOST}/${idOf(text)}.json`
  const query = queryOf(text)
  const near = query.has('p2') ? 'p2' : 'p1'
  const turn = turnOfLink(query)
  return turn === 0 ? { url, near } : { url, near, turn }
}
