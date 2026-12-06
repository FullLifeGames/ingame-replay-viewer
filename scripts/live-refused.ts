// What the guard of the local Showdown server refused (#178): each line it writes names a host, and
// the pinned server asks two hosts by itself (R30). The e2e and the practice run fail on any other.

/** The Tor exit list and the ladder tops of Showdown's site, both asked by the pinned server. */
const REFUSED_HOSTS: ReadonlySet<string> = new Set(['check.torproject.org', 'pokemonshowdown.com'])

/** The host of a line `live-guard: refused <host>:<port>`, `<host> (lookup)` or `<host> (query)`. */
export const refusedHost = (line: string): string =>
  /^live-guard: refused (.+?)(?::\d+| \((?:lookup|query)\))$/.exec(line)?.[1] ?? line

/** The hosts of the refused lines that the pinned server does not ask by itself. */
export const unexpectedRefusals = (lines: readonly string[]): string[] =>
  lines.map(refusedHost).filter((host) => !REFUSED_HOSTS.has(host))
