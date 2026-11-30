// The label of a move's line in the move bank (#142, D9), by the client's rule alone:
// BtlString_FormatMoveMsg (btl_string.c) loads line `move * stride + variant`, with
// GetMonVariant's own row for the player's Pokémon and its foe row for the other side's in a
// trainer battle. build/gen5/bw2.json keeps the rule (`text.moveMessage`), and the run scripts read
// the labels from the checkout's bank, as they read each line's text. The run's log and the
// spike's scenes both name a move's line through here.
import type { TextNumbers } from '../src/gen5/bw2-numbers.ts'
import { MOVE_LINE_PREFIX, moveLineIndex, textLabels } from './gen5-bw2-text.ts'
import type { Side } from './gen5-moment-scene.ts'

/** The last bank read and its labels by line, as a run names many moves from one bank. */
let read: { readonly bank: string; readonly labels: readonly string[] } | undefined

/** The label of each line of the move bank `bank`, by its index. */
function labelsOf(bank: string): readonly string[] {
  if (read?.bank !== bank) {
    const labels: string[] = []
    for (const [label, index] of Object.entries(textLabels(bank, 'move'))) labels[index] = label
    read = { bank, labels }
  }
  return read.labels
}

/** The label of the line "X used Y!" of move number `move` for `side`'s Pokémon in the move bank
 * `bank`, or none for a row outside the table: past the bank's end, or a row that holds no line
 * of that variant, as the bank's empty rows before the first move. */
export function moveLabel(
  bank: string,
  rule: TextNumbers['moveMessage'],
  move: number,
  side: Side,
): string | undefined {
  const variant = side === 'near' ? 'own' : 'foe'
  const label = labelsOf(bank)[moveLineIndex(rule, move, variant)]
  return label?.startsWith(MOVE_LINE_PREFIX[variant]) === true ? label : undefined
}
