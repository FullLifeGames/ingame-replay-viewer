// The address of a live page of ours for the frame in Showdown's battle room (#247). The page
// server writes its addresses in a line before the add-on's bundle (scripts/live-serve-routes.ts),
// each with the live page's path, so no address of the user's network stands in the source.

import { ROOM_QUERY } from '../live/room-port'

/** The addresses among `pages` of the page at `path`, such as `/live/emerald/`. */
export const pagesAt = (pages: readonly string[], path: string): string[] =>
  pages.filter((address) => new URL(address).pathname === path)

/**
 * The frame's address for the page at `path` among `pages`, under a Showdown page of `scheme`
 * (`http:` or `https:`): the first of the same scheme, else one over https. None under https where
 * the add-on knows that page over http alone, since the browser refuses such a frame.
 */
export function roomPage(
  pages: readonly string[],
  scheme: string,
  path: string,
): string | undefined {
  const known = pagesAt(pages, path)
  const page = [scheme, 'https:']
    .map((each) => known.find((address) => address.startsWith(`${each}//`)))
    .find((address) => address !== undefined)
  return page === undefined ? undefined : `${page}?${ROOM_QUERY}`
}
