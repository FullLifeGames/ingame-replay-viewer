// The verdict of a tap on RUN in the live run of the targets (#230, `--targets`). The direct entry
// starts a trainer battle, in which Black 2 asks nothing: it closes the menu, says that there is no
// running from a Trainer battle, and opens the menu again (`BattleClient_ActionSelectEscape` in
// pokebw2). The page says nothing meanwhile, so the run reads the lower screen. It also names the
// scenes a menu shows of Transform in a double (#272). Pure: gen5-live-targets-steps.ts runs under
// plain Node.

/** What the run saw around RUN: what kept the tap from the game, if anything, whether the client
 * answered the tap with an action, the shares of the lower screen that differ from the menu's while
 * the line stands and once the menu is back (undefined for a frame the core did not write), and the
 * choices the page handed out meanwhile. */
export interface RunTap {
  readonly inTheWay?: string | undefined
  readonly answered: boolean
  readonly closed: number | undefined
  readonly left: number | undefined
  readonly handed: number
}

/** The closed menu differs from the open one in more of the lower screen than this. */
const CLOSED = 0.2
/** The menu that came back differs from the menu before RUN by less than this. */
const SAME = 0.1

const share = (value: number) => `${String(Math.round(value * 100))} %`

/** What went wrong around RUN, or undefined where the game refused it and opened the menu again. */
export function runFault(tap: RunTap): string | undefined {
  const { answered, closed, left, handed } = tap
  if (tap.inTheWay !== undefined) return `the tap did not reach RUN: ${tap.inTheWay}`
  if (handed !== 0) return `the page handed out ${String(handed)} choice after RUN`
  if (answered) return 'the client answered RUN with an action'
  if (closed === undefined || left === undefined) return 'no frame of the screen around RUN'
  if (closed <= CLOSED) return `the menu stayed: ${share(closed)} of the lower screen changed`
  if (left >= SAME) return `the menu did not come back: ${share(left)} still differs`
  return undefined
}

/** The scenes a menu shows: the two pictures where the game's copies are the simulator's and the
 * near left Pokémon and a foe turned into another one, and the copied moves where the menu holds
 * the request's moves of the turned one. `clients` are the two near and then the two far Pokémon
 * in front, as the simulator has them. */
export function menuScenes(
  clients: readonly { readonly transformed: boolean }[],
  held: { readonly moves: boolean; readonly copies: boolean },
): ('twoPictures' | 'copiedMenu')[] {
  const [near, , ...far] = clients.map(({ transformed }) => transformed)
  const pictures = held.copies && near === true && far.includes(true)
  const copied = held.moves && near === true
  return [...(pictures ? ['twoPictures' as const] : []), ...(copied ? ['copiedMenu' as const] : [])]
}
