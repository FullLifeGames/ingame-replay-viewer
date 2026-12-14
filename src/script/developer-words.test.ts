// The "Not shown in the game" list prints each dropped line's detail as it is, so a detail names
// things as the visitor knows them: no "keyword argument", no "no rule", no kind of Showdown's
// protocol between bars (#197, R18).
import { describe, expect, it } from 'vitest'

import { NAMED_KINDS, noRuleReason } from './census'
import { keywordDetail } from './details'
import { DEVELOPER_WORDS, gen7ScriptOf, NEXT, scriptOf } from './testing'

const detailOf = (script: ReturnType<typeof scriptOf>): string => {
  const detail = script.dropped.at(-1)?.detail
  if (detail === undefined) throw new Error('the last dropped line has no detail')
  return detail
}

describe('no detail holds developer words', () => {
  it('names the pattern', () => {
    expect(DEVELOPER_WORDS.test('keyword argument [of]')).toBe(true)
    expect(DEVELOPER_WORDS.test('no rule for |move|')).toBe(true)
    expect(DEVELOPER_WORDS.test('its mark [of], which the viewer does not read yet')).toBe(false)
  })

  it.each(Object.entries(NAMED_KINDS))('says the named kind %s in words', (_kind, entry) => {
    expect(entry.reason).not.toMatch(DEVELOPER_WORDS)
  })

  it('says a kind off the list in words', () => {
    expect(noRuleReason('|move|')).not.toMatch(DEVELOPER_WORDS)
    expect(noRuleReason('|move|')).toBe('a kind of line newer than the viewer')
  })

  it('says a keyword the rule does not read in words', () => {
    expect(keywordDetail('of')).not.toMatch(DEVELOPER_WORDS)
    expect(keywordDetail('of')).toBe('its mark [of], which the viewer does not read yet')
  })

  it.each([
    ['a positional part', ['|turn|1|extra']],
    ['a keyword', ['|switch|p1a: Zapdos|Zapdos|100/100|[of] p2a: Tyranitar']],
    ['a newer kind', ['|-swapsideconditions|']],
  ])('says %s of a line in words', (_what, lines) => {
    const detail = detailOf(scriptOf(...lines))

    expect(detail).not.toMatch(DEVELOPER_WORDS)
    expect(detail).toMatch(/does not (read|show)/)
  })

  it('says a field condition and a forme change for good in words', () => {
    const field = gen7ScriptOf(
      '|switch|p1a: Tapu Koko|Tapu Koko|100/100',
      '|-fieldstart|move: Water Sport',
    )
    const forme = gen7ScriptOf(
      '|switch|p1a: Eternatus|Eternatus|100/100',
      '|detailschange|p1a: Eternatus|Eternatus-Eternamax',
    )

    expect(field.dropped.at(-1)?.line).toBeGreaterThan(NEXT)
    for (const script of [field, forme]) {
      expect(detailOf(script)).not.toMatch(DEVELOPER_WORDS)
      expect(detailOf(script)).toMatch(/which the viewer does not show yet$/)
    }
  })
})
