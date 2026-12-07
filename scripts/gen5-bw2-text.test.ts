import { describe, expect, it } from 'vitest'

import { TEXT_INPUT } from './gen5-bw2-text.fixtures'
import { moveLineIndex, moveMessage, textLabels, textNumbers } from './gen5-bw2-text'

// Invented: a bank of three lines, its pad line last, as each of pokebw2's text banks ends.
const BANK = [
  'Bank0042_Text_First = One line.',
  'Bank0042_Text_Second = Another\\nline!',
  'Bank0042_Text_Third = ',
  '\\pad{17}',
  '',
].join('\n')

// Scene: the game finds a line by its index in the bank, so a label's number is its line.
describe('textLabels', () => {
  it('gives each label the index of its line', () => {
    expect(textLabels(BANK, 'standard')).toEqual({
      Bank0042_Text_First: 0,
      Bank0042_Text_Second: 1,
      Bank0042_Text_Third: 2,
    })
  })

  it('skips the pad line at the end alone', () => {
    const padFirst = ['\\pad{17}', 'Bank0042_Text_First = One line.'].join('\n')
    expect(() => textLabels(padFirst, 'set')).toThrow('set: cannot read the first line')
  })

  it('refuses a line of another shape by the bank and the label before it', () => {
    const odd = ['Bank0042_Text_First = One line.', 'a line without a label', '\\pad{3}'].join('\n')
    expect(() => textLabels(odd, 'set')).toThrow(
      'set: cannot read the line after Bank0042_Text_First',
    )
  })

  it('refuses a repeated label', () => {
    const twice = ['Bank0042_Text_First = One.', 'Bank0042_Text_First = Two.'].join('\n')
    expect(() => textLabels(twice, 'standard')).toThrow(
      'standard: the label Bank0042_Text_First stands twice',
    )
  })
})

// Scene: the generated file keeps the standard bank's and the set bank's labels apart.
describe('textNumbers', () => {
  it('reads the standard and the set bank by their roles', () => {
    const text = textNumbers(TEXT_INPUT)
    expect(text.standard.Bank0019_Text_ButFailed).toBe(4)
    expect(text.set.Bank0018_Text_RestoredLittleHpUsing).toBe(2)
    expect(Object.keys(text.standard)).toHaveLength(28)
    expect(Object.keys(text.set)).toHaveLength(106)
  })
})

// Scene: the run's log names "The foe's Rotom used Will-O-Wisp!" by the line the client loads:
// line move * stride + variant of the move bank (BtlString_FormatMoveMsg, GetMonVariant; #142).
describe('moveMessage', () => {
  const { stringC, moveBank } = TEXT_INPUT

  it("reads the move line's stride and variants from btl_string.c by name", () => {
    expect(moveMessage(stringC, moveBank)).toEqual({ stride: 4, own: 3, foe: 0 })
    expect(textNumbers(TEXT_INPUT).moveMessage).toEqual({ stride: 4, own: 3, foe: 0 })
  })

  it('refuses a bank whose row of a move holds no Used label, by the label', () => {
    const own = moveBank.replace('Bank0016_Text_UsedBrambleLash =', 'Bank0016_Text_LashedOut =')
    expect(() => moveMessage(stringC, own)).toThrow(
      new Error("move: Bank0016_Text_LashedOut stands at a move's own line, no Used label"),
    )
    const foe = moveBank.replace('Bank0016_Text_FoesUsedThistl =', 'Bank0016_Text_Thistl =')
    expect(() => moveMessage(stringC, foe)).toThrow(
      new Error("move: Bank0016_Text_Thistl stands at a move's foe line, no FoesUsed label"),
    )
  })

  it('refuses a bank that ends inside a row', () => {
    const cut = moveBank.replace(
      'Bank0016_Text_UsedThistleDown = {0102:0} used\\nThistle-Down!\n',
      '',
    )
    expect(() => moveMessage(stringC, cut)).toThrow(
      new Error('move: the bank ends inside a row of its stride'),
    )
  })

  it('refuses a stride that is no literal, or a load by another index', () => {
    const named = stringC.replace('move *= 4;', 'move *= STRIDE;')
    expect(() => moveMessage(named, moveBank)).toThrow(
      new Error('BtlString_FormatMoveMsg: the stride is no number literal'),
    )
    const other = stringC.replace('(move + variant)', '(move)')
    expect(() => moveMessage(other, moveBank)).toThrow(
      new Error('BtlString_FormatMoveMsg loads no line move + GetMonVariant(monId)'),
    )
  })

  it('refuses a GetMonVariant of another shape', () => {
    const fourth = stringC.replace('return 3;', 'if (monId) { return 1; }\n    return 3;')
    expect(() => moveMessage(fourth, moveBank)).toThrow(
      new Error('GetMonVariant: no three returns, the wild row, the foe row and the own row'),
    )
    const wide = stringC.replace('return 3;', 'return 4;')
    expect(() => moveMessage(wide, moveBank)).toThrow(
      new Error('GetMonVariant: the variants are not three rows of the stride'),
    )
  })
})

// Scene: the run's log finds Sprout's line on each side by the client's rule.
describe('moveLineIndex', () => {
  it("gives the index of a move's own and foe line", () => {
    const rule = { stride: 4, own: 3, foe: 0 }
    expect(moveLineIndex(rule, 2, 'own')).toBe(11)
    expect(moveLineIndex(rule, 2, 'foe')).toBe(8)
  })
})
