// The verdict of a scene of the live run of the condition counts (#202, `--conditions`): it comes
// from what the page recorded, never from a look at the frames. A refusal is met when the page
// handed out no choice and its menu of the same request stood again; a pick is met when the page
// handed out the choice the act holds, with the ID of the request. Pure, with no import of
// src/script/: scripts/gen5-live-conditions-steps.ts runs under plain Node.

/** What a refusal leaves on the page: how many choices it had handed out before and after the
 * pick, and whether its menu of the same request stood again. */
export interface Recorded {
  readonly before: number
  readonly after: number
  readonly menuAgain: boolean
}

/** A refusal is met when no choice went out and the same menu stood again. */
export const refusalMet = ({ before, after, menuAgain }: Recorded): boolean =>
  after === before && menuAgain

/** A pick goes out when the page handed out its choice, with the ID of the request. */
export const goesOut = (handed: string | undefined, choice: string, rqid: number | undefined) =>
  handed === `${choice}|${String(rqid)}`
