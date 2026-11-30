import { describe, expect, it } from 'vitest'

import { moveMessage } from './gen5-bw2-text'
import { TEXT_INPUT } from './gen5-bw2-text.fixtures'
import { moveLabel } from './gen5-move-lines'

// The invented move bank of the text fixtures: an empty row first, then three moves in rows of
// the fixture's own stride. The third move's foe label is cut short of its name, as the bank cuts
// a long name, so no rule by the move's name finds it.
const { moveBank: BANK } = TEXT_INPUT
const RULE = moveMessage(TEXT_INPUT.stringC, BANK)
const rows = BANK.split('\n').length

describe('moveLabel', () => {
  // Scene: the run's log names the far Pokémon's move line by the client's rule (#142, D9).
  it('finds the far side’s line of a move whose label is cut short', () => {
    expect(moveLabel(BANK, RULE, 3, 'far')).toBe('Bank0016_Text_FoesUsedThistl')
  })

  it('finds the near side’s line of the same move as the own row', () => {
    expect(moveLabel(BANK, RULE, 3, 'near')).toBe('Bank0016_Text_UsedThistleDown')
    expect(moveLabel(BANK, RULE, 1, 'far')).toBe('Bank0016_Text_FoesUsedSprout')
  })

  // Scene: a move number past the bank, or the empty row before the moves, gives no label; the
  // log names the move instead and the run goes on.
  it('gives no label for a row outside the table', () => {
    expect(moveLabel(BANK, RULE, 0, 'near')).toBeUndefined()
    expect(moveLabel(BANK, RULE, rows, 'far')).toBeUndefined()
  })
})
