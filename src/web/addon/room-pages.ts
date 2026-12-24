// The address of our live page for the frame in Showdown's battle room (#247). The page server
// writes its addresses in a line before the add-on's bundle (scripts/live-serve-routes.ts), each
// with the live page's path, so no address of the user's network stands in the source.

import { ROOM_QUERY } from '../live/room-port'

/**
 * The frame's address among `pages` under a Showdown page of `scheme` (`http:` or `https:`): the
 * first of the same scheme, else one over https. None under https where the add-on knows our page
 * over http alone, since the browser refuses such a frame.
 */
export function roomPage(pages: readonly string[], scheme: string): string | undefined {
  const page = [scheme, 'https:']
    .map((each) => pages.find((address) => address.startsWith(`${each}//`)))
    .find((address) => address !== undefined)
  return page === undefined ? undefined : `${page}?${ROOM_QUERY}`
}
