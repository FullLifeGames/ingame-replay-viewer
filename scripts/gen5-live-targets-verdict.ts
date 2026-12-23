// The verdict of the question behind RUN in the live run of the targets (#230, `--targets`). The
// page says nothing while the question is open, so the run reads the lower screen: a question
// changes it, and B leads back to the menu's own picture. Pure: gen5-live-targets-steps.ts runs
// under plain Node.

/** What the run saw around RUN: what kept the tap from the game, if anything, whether the client answered the tap itself, the shares of the
 * lower screen that differ from the menu's after the tap and after B (undefined for a frame the
 * core did not write), and the choices the page handed out meanwhile. */
export interface Asked {
  readonly inTheWay?: string | undefined
  readonly answered: boolean
  readonly opened: number | undefined
  readonly left: number | undefined
  readonly handed: number
}

/** A question covers more of the lower screen than this. */
const OPENED = 0.2
/** The menu after B differs from the menu before RUN by less than this. */
const SAME = 0.1

const share = (value: number) => `${String(Math.round(value * 100))} %`

/** What went wrong around RUN, or undefined where the question opened and was declined. */
export function runFault(asked: Asked): string | undefined {
  const { answered, opened, left, handed } = asked
  if (asked.inTheWay !== undefined) return `the tap did not reach RUN: ${asked.inTheWay}`
  if (handed !== 0) return `the page handed out ${String(handed)} choice after RUN`
  if (answered) return 'the client answered RUN with no question'
  if (opened === undefined || left === undefined) return 'no frame of the screen around RUN'
  if (opened <= OPENED) return `no question opened: ${share(opened)} of the lower screen changed`
  if (left >= SAME) return `B did not lead back to the menu: ${share(left)} still differs`
  return undefined
}
