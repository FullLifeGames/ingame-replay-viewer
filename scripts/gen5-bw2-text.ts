// The labels of the battle's text banks (#107), from pokebw2 at its pin: the standard bank, whose
// lines go out as SC_MSG_STD, and the set bank, whose lines go out as SC_MSG_SET (the bank order
// in btl_string.c). Each line of a bank is `<label> = <text>`, the game finds a line by its index,
// and each bank ends in a `\pad{…}` line. Part of build/gen5/bw2.json as each label's index; the
// errors name the bank's role and labels, and show no index and no text of the game. Beside them
// the client's rule for a move's line in the move bank (#142, D9), which the reader holds to every
// row of that bank.
import type { TextNumbers } from '../src/gen5/bw2-numbers.ts'

import { bw2Error } from './gen5-bw2-error.ts'
import { bodyText, literalOf } from './gen5-bw2-flow.ts'

/** The two banks, the move bank and btl_string.c, which loads a move's line, by role. */
export const TEXT_SOURCES = {
  standardBank: 'res/text/system/0019.txt',
  setBank: 'res/text/system/0018.txt',
  moveBank: 'res/text/system/0016.txt',
  stringC: 'src/battle/btl_string.c',
}

/** The texts of TEXT_SOURCES by role. */
export type TextInput = Record<keyof typeof TEXT_SOURCES, string>

const LABELLED = /^(Bank\d{4}_Text_\w+) = /
const PAD = /^\\pad\{\d+\}$/

/** The lines of a bank's text, without the empty one after its last newline and without its pad
 * line at the end. */
function bankLines(bank: string): string[] {
  const lines = bank.split('\n')
  if (lines.at(-1) === '') lines.pop()
  if (PAD.test(lines.at(-1) ?? '')) lines.pop()
  return lines
}

/** Each label of a bank with its line's index; throws by `name` on a line of another shape, which
 * it names by the label before it, and on a repeated label. The game's text stays out of an
 * error, as CI's log is public. */
export function textLabels(bank: string, name: string): Record<string, number> {
  const labels: Record<string, number> = {}
  let last: string | undefined
  for (const [index, line] of bankLines(bank).entries()) {
    const label = LABELLED.exec(line)?.[1]
    if (label === undefined) {
      const where = last === undefined ? 'the first line' : `the line after ${last}`
      throw bw2Error(`${name}: cannot read ${where}`)
    }
    if (Object.hasOwn(labels, label)) throw bw2Error(`${name}: the label ${label} stands twice`)
    labels[label] = index
    last = label
  }
  return labels
}

/** The client's rule for a move's line in the move bank. */
type MoveMessage = TextNumbers['moveMessage']

/** The start of each variant's label in the move bank: "X used Y!" and "The foe's X used Y!". */
export const MOVE_LINE_PREFIX = {
  own: 'Bank0016_Text_Used',
  foe: 'Bank0016_Text_FoesUsed',
} as const

/** The index of `move`'s line for the player's Pokémon (`own`) or the foe's (`foe`): the line
 * BtlString_FormatMoveMsg loads, `move * stride + variant`. */
export const moveLineIndex = (rule: MoveMessage, move: number, variant: 'own' | 'foe'): number =>
  move * rule.stride + rule[variant]

const FORMAT = 'BtlString_FormatMoveMsg'
const VARIANT = 'GetMonVariant'

/** The stride of BtlString_FormatMoveMsg's `move *= <literal>;`, which loads line
 * `move + variant` with GetMonVariant's variant. */
function moveStride(stringC: string): number {
  const body = bodyText(stringC, FORMAT)
  const strides = [...body.matchAll(/\bmove \*= ([^;]+);/g)]
  if (strides.length !== 1) {
    throw bw2Error(`${FORMAT} scales the move (move *= …;) not exactly once`)
  }
  if (!/\bvariant = GetMonVariant\(monId\);/.test(body) || !body.includes('(move + variant)')) {
    throw bw2Error(`${FORMAT} loads no line move + GetMonVariant(monId)`)
  }
  return literalOf(strides[0]?.[1] ?? '', FORMAT, 'stride')
}

/** GetMonVariant's three returns by place, the wild row, the foe row and the own row; the own
 * and the foe variant, each a row of the stride's own. */
function variants(stringC: string, stride: number): Omit<MoveMessage, 'stride'> {
  const returns = [...bodyText(stringC, VARIANT).matchAll(/\breturn ([^;]+);/g)].map(
    ([, value = '']) => value,
  )
  if (returns.length !== 3) {
    throw bw2Error(`${VARIANT}: no three returns, the wild row, the foe row and the own row`)
  }
  const rows = returns.map((value) => literalOf(value, VARIANT, 'variant'))
  if (new Set(rows).size !== 3 || rows.some((row) => row >= stride)) {
    throw bw2Error(`${VARIANT}: the variants are not three rows of the stride`)
  }
  const [, foe = -1, own = -1] = rows
  return { own, foe }
}

const EMPTY = 'Bank0016_Text_Empty'

/** Throws by label on a move bank that the rule does not read: one that ends inside a row, or a
 * row past the leading empty ones whose own line is no Used label or whose foe line is no
 * FoesUsed label. */
function checkMoveBank(bank: string, rule: MoveMessage): void {
  const labels: string[] = []
  for (const [label, index] of Object.entries(textLabels(bank, 'move'))) labels[index] = label
  if (labels.length % rule.stride !== 0) {
    throw bw2Error('move: the bank ends inside a row of its stride')
  }
  const rows = labels.length / rule.stride
  const first = Array.from({ length: rows }, (_, move) => move).findIndex(
    (move) => !(labels[moveLineIndex(rule, move, 'own')] ?? '').startsWith(EMPTY),
  )
  for (let move = Math.max(first, 0); move < rows; move++) {
    const own = labels[moveLineIndex(rule, move, 'own')] ?? ''
    const foe = labels[moveLineIndex(rule, move, 'foe')] ?? ''
    if (!own.startsWith(MOVE_LINE_PREFIX.own)) {
      throw bw2Error(`move: ${own} stands at a move's own line, no Used label`)
    }
    if (!foe.startsWith(MOVE_LINE_PREFIX.foe)) {
      throw bw2Error(`move: ${foe} stands at a move's foe line, no FoesUsed label`)
    }
  }
}

/** The client's rule for a move's line (BtlString_FormatMoveMsg and GetMonVariant in
 * btl_string.c), held to every move's row of the move bank. */
export function moveMessage(stringC: string, moveBank: string): MoveMessage {
  const stride = moveStride(stringC)
  const rule = { stride, ...variants(stringC, stride) }
  checkMoveBank(moveBank, rule)
  return rule
}

/** The labels of the standard and the set bank, and the move line's rule. */
export const textNumbers = (input: TextInput): TextNumbers => ({
  standard: textLabels(input.standardBank, 'standard'),
  set: textLabels(input.setBank, 'set'),
  moveMessage: moveMessage(input.stringC, input.moveBank),
})
