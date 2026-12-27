// The verdicts of a menu of the live run of copied moves and the Choice lock (#241, `--transform`):
// the front's move slots in main RAM against Showdown's request, the clients' copies against the
// simulator (#262), the list beside the game against the rows of the log so far, and whether the
// page printed a line of ours over a refused pick. Pure, with no import of src/script/:
// scripts/gen5-live-transform-steps.ts runs under plain Node.
import type { HeldMove } from './gen5-live-page.ts'

/** The list beside the game, each row as one text. */
export interface Listed {
  readonly heading: string
  readonly rows: readonly string[]
  readonly apart: readonly string[]
}

const slotsText = (slots: readonly HeldMove[]) =>
  slots.map(({ move, pp, maxPp }) => `${String(move)} ${String(pp)}/${String(maxPp)}`).join(', ')

/** Why `held`, the slots in main RAM, are not `asked`, the request's; undefined where they are. */
export function movesMiss(
  held: readonly HeldMove[],
  asked: readonly HeldMove[],
): string | undefined {
  const [game, showdown] = [slotsText(held), slotsText(asked)]
  return game === showdown ? undefined : `the game holds ${game}; the request ${showdown}`
}

/** A Pokémon as the clients' copy of it must be: whether it turned into another one since it came
 * in, and its moves by number where the run holds them. */
export interface ClientWant {
  readonly species: string
  readonly transformed: boolean
  readonly moves?: readonly number[]
}

/** The same of the copy read from main RAM. */
export interface ClientMon {
  readonly transformed: boolean
  readonly moves: readonly number[]
}

/** Why the copies `held` are not `want`, in its order; undefined where they are. The flag says that
 * the client turned the Pokémon into the other one, which also changes its picture; the frames show
 * the picture itself. */
export function clientsMiss(
  held: readonly ClientMon[],
  want: readonly ClientWant[],
): string | undefined {
  const misses = want.flatMap(({ species, transformed, moves }, i) => {
    const mon = held[i]
    if (mon === undefined) return [`${species} was not read`]
    const flag =
      mon.transformed === transformed
        ? []
        : [`${species} ${mon.transformed ? 'is' : 'is not'} transformed`]
    const other = moves !== undefined && moves.join() !== mon.moves.join()
    return other ? [...flag, `${species} holds ${mon.moves.join()} for ${moves.join()}`] : flag
  })
  return misses.length === 0 ? undefined : misses.join('; ')
}

/** Why the page's list is not `want`; undefined where it is. */
export function listMiss(shown: Listed | undefined, want: Listed): string | undefined {
  if (shown === undefined) return 'the page shows no list'
  if (shown.heading !== want.heading) {
    return `the list says "${shown.heading}", the log so far "${want.heading}"`
  }
  for (const part of ['rows', 'apart'] as const) {
    const [page, log] = [shown[part], want[part]]
    const places = Array.from({ length: Math.max(page.length, log.length) }, (_, i) => i)
    const at = places.find((i) => page[i] !== log[i])
    if (at !== undefined) {
      return `${part} ${String(at + 1)}: "${page[at] ?? 'none'}" for "${log[at] ?? 'none'}"`
    }
  }
  return undefined
}

/** Whether a row names the line of Mimic's copy, which Black 2 does not play. */
export const namesMimic = ({ rows }: Pick<Listed, 'rows'>): boolean =>
  rows.some((row) => row.includes('|-start|') && row.includes('|Mimic|'))

/** Whether the run in hand printed a page of ours, whose blocks are named `refused<n>`
 * (refusalBlocks in src/gen5/menu.ts). The game's own refusal plays no block of the page's. */
export const printedOurs = (marks: readonly { readonly name: string }[]): boolean =>
  marks.some(({ name }) => name.startsWith('refused'))
