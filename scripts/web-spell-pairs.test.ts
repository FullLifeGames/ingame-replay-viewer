import { describe, expect, it } from 'vitest'

import { judgeSpellPairs, type SpellPair } from './web-spell-pairs.ts'

/** Pairs written as the line writes them: the spells with a pick, then those without. */
const pairs = (text: string): SpellPair[] =>
  text.split(' ').map((pair) => {
    const [pick = 0, control = 0] = pair.split(':').map(Number)
    return { pick, control }
  })

describe('judgeSpellPairs (#201)', () => {
  it('passes a run with no dry spell', () => {
    expect(judgeSpellPairs(pairs('0:0 0:0 0:0 0:0 0:0 0:0 0:0')).passes).toBe(true)
  })

  it('fails a page that breaks the sound at each of ten picks on a quiet machine', () => {
    const verdict = judgeSpellPairs(pairs('1:0 1:0 1:0 1:0 1:0 1:0 1:0 1:0 1:0 1:0'))
    expect(verdict).toEqual({
      passes: false,
      line: 'dry spells: 10 with a pick, 0 without, by pair 1:0 1:0 1:0 1:0 1:0 1:0 1:0 1:0 1:0 1:0; chance alone does this in 0.1 % of runs',
    })
  })

  it('fails seven pairs with a spell at the pick alone, and passes six', () => {
    expect(judgeSpellPairs(pairs('1:0 1:0 1:0 1:0 1:0 1:0 1:0')).passes).toBe(false)
    expect(judgeSpellPairs(pairs('1:0 1:0 1:0 1:0 1:0 1:0 0:0')).passes).toBe(true)
    expect(judgeSpellPairs(pairs('1:0 1:0 1:0 1:0 1:0 1:0 1:0 0:0 0:0 0:0')).passes).toBe(false)
  })

  it('fails such a page with spells of the machine on either side', () => {
    expect(judgeSpellPairs(pairs('2:0 1:0 1:1 2:1 3:0 1:0 1:0 2:0 1:1 1:0')).passes).toBe(false)
  })

  it('passes a loaded machine whose spells fall on either side', () => {
    expect(judgeSpellPairs(pairs('1:0 0:2 1:1 3:0 0:1 0:0 2:1 1:0 0:1 1:1')).passes).toBe(true)
  })

  it('takes a burst of spells in one stretch as one toss', () => {
    const verdict = judgeSpellPairs(pairs('9:0 0:0 0:0 0:0 0:0 0:0 0:0 0:0 0:0 0:0'))
    expect(verdict.passes, verdict.line).toBe(true)
  })

  it('passes more spells without a pick than with one', () => {
    expect(judgeSpellPairs(pairs('0:1 0:1 0:1 0:1 0:1 0:1 0:1')).passes).toBe(true)
  })

  it('fails a run of fewer than seven pairs, which could not fail by its spells', () => {
    const verdict = judgeSpellPairs(pairs('0:0 0:0 0:0 0:0 0:0 0:0'))
    expect(verdict.passes).toBe(false)
    expect(verdict.line).toContain('6 pairs are too few to judge')
  })
})
