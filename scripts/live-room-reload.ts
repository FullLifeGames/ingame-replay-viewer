// What the runs of both games in Showdown's battle room check of a reload of the player's tab
// (#260): the names and sentences that they share, and the silence of a game that writes no sound on
// its way. Pure.

/** The checks that read the same for both games. */
export const RELOAD_CHECKS = {
  reloadButton:
    'after a reload of Showdown’s tab the button stands at the turn’s menu, and its press starts ' +
    'the game with no question for the file',
  reloadStands: 'the game comes to the battle’s turn, in this time from the press',
  reloadBack: 'at the turn the sound is back',
  reloadPick:
    'on the way a pick on Showdown’s own buttons takes the click and stands in the server’s log',
  reloadParties: 'at the next two menus the game’s party is that of the request',
} as const

/** Whether a line that was read is `wanted`; no line read fails. */
export function lineVerdict(
  line: string | undefined,
  wanted: string,
): { ok: boolean; saw: string } {
  if (!line) return { ok: false, saw: 'no line read' }
  const ok = line === wanted
  return { ok, saw: `the line reads "${line}"${ok ? '' : `, not "${wanted}"`}` }
}

/** Whether the game wrote no sample on its way, by its count at each look. */
export function noSampleIn(counts: readonly number[]): { ok: boolean; saw: string } {
  if (counts.length === 0) return { ok: false, saw: 'no look found the game on its way' }
  const most = Math.max(...counts)
  const looks = `${String(counts.length)} look${counts.length === 1 ? '' : 's'} on the way`
  return { ok: most === 0, saw: `${looks}, ${most === 0 ? 'no' : String(most)} samples written` }
}
