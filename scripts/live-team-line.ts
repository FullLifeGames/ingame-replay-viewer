// A team as Showdown's clients keep it in their storage (#185): the key, and one line per team.
// The practice run's tab (scripts/gen5-live-practice-client.ts) and the start page of the two
// windows (scripts/live-start.ts, #247) write it.
import type { PackedTeam } from './live-teams.ts'

/** Both clients keep their teams under this key, one team per line. */
export const TEAMS_KEY = 'showdown_teams'

/**
 * The team as a line of the clients' storage: `<format>]<name>|<packed team>`, as the old client's
 * `Storage.unpackLine` (src/oldclient/storage.js) and the new one's `unpackLine`
 * (src/client-main.ts) read it at the pin. A `/` before the `|` would start a folder. A random
 * format's entry (`null`) has no team, so it gets no line.
 */
export function teamLine(team: PackedTeam): string {
  if (/[/|\n]/.test(team.name)) {
    throw new RangeError(`live: the storage line cannot hold the team name "${team.name}"`)
  }
  return team.team === 'null' ? '' : `${team.format}]${team.name}|${team.team}`
}
