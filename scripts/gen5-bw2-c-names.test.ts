import { describe, expect, it } from 'vitest'

import { byNameHits, cConstants, cNames, cTables, sourceTexts } from './gen5-bw2-c-names'

// Invented C for the spec: names and numbers of its own.
const REAL_H = `#define WIDGET_LIMIT 12
#define WIDGET_SHIFT (0x20u)
#define WIDGET_NONE -1
#define WIDGET_NAMED OTHER_NAME
// #define WIDGET_HIDDEN 77
enum WidgetKind {
    WIDGET_FIRST,
    WIDGET_SECOND = 5,
    WIDGET_THIRD,
    WIDGET_FLAG = 1 << 4,
    WIDGET_AFTER_FLAG,
    WIDGET_NAMED_TOO = WIDGET_THIRD,
    WIDGET_LOST,
};`

const REAL_C = `static const u8 sWidgetRows[2][3] = {
    { 7, 0, 9 },
    { 4, Widget_Name, -1 },
};
/* static const u8 sWidgetGone[] = { 31, 32 }; */
static const u16 sWidgetOther[] = { 40, 41 };`

describe('cConstants', () => {
  it('reads a define with a plain value, in parentheses or with a suffix, and its negative', () => {
    const constants = cConstants(REAL_H)
    expect(constants.get('WIDGET_LIMIT')).toEqual(new Set([12]))
    expect(constants.get('WIDGET_SHIFT')).toEqual(new Set([0x20]))
    expect(constants.get('WIDGET_NONE')).toEqual(new Set([-1]))
    expect(constants.has('WIDGET_NAMED')).toBe(false)
  })

  it('counts an enum on from each explicit value and stops after one it cannot read', () => {
    const constants = cConstants(REAL_H)
    expect(constants.get('WIDGET_FIRST')).toEqual(new Set([0]))
    expect(constants.get('WIDGET_THIRD')).toEqual(new Set([6]))
    expect(constants.get('WIDGET_FLAG')).toEqual(new Set([16]))
    expect(constants.get('WIDGET_AFTER_FLAG')).toEqual(new Set([17]))
    expect(constants.has('WIDGET_NAMED_TOO')).toBe(false)
    expect(constants.has('WIDGET_LOST')).toBe(false)
  })

  it('ignores a commented define and keeps every value a name gets', () => {
    const constants = cConstants(`${REAL_H}\n#define WIDGET_LIMIT 13`)
    expect(constants.has('WIDGET_HIDDEN')).toBe(false)
    expect(constants.get('WIDGET_LIMIT')).toEqual(new Set([12, 13]))
  })
})

describe('cTables', () => {
  it("flattens a nested table's cells, a name read as no number", () => {
    expect(cTables(REAL_C).get('sWidgetRows')).toEqual([[7, 0, 9, 4, undefined, -1]])
  })

  it('keeps one list per definition and skips a commented table', () => {
    const tables = cTables(`${REAL_C}\nstatic const u16 sWidgetOther[] = { 42 };`)
    expect(tables.get('sWidgetOther')).toEqual([[40, 41], [42]])
    expect(tables.has('sWidgetGone')).toBe(false)
  })
})

// Scene: a fixture that copies a constant or a cell of pokebw2 under its name fails by name.
describe('byNameHits', () => {
  it('names a define, an enum member and a table cell equal to the real one', () => {
    const fixture = `#define WIDGET_LIMIT 12
enum { WIDGET_ZERO_PAD, WIDGET_SECOND = 4, WIDGET_THIRD };
static const u8 sWidgetRows[][3] = { { 7, 1, 2 }, { 3, 3, 3 } };`
    expect(byNameHits([fixture], cNames([REAL_H, REAL_C]))).toEqual([
      'WIDGET_LIMIT',
      'sWidgetRows[0]',
    ])
    expect(byNameHits([fixture], cNames([REAL_C, '#define WIDGET_THIRD 5']))).toEqual([
      'WIDGET_THIRD',
      'sWidgetRows[0]',
    ])
  })

  it('skips 0 and -1, which every invented enum and table shares by construction', () => {
    const fixture = `#define WIDGET_NONE -1
enum { WIDGET_FIRST };
static const u8 sWidgetRows[][3] = { { 8, 0, 8 }, { 8, 8, -1 } };`
    expect(byNameHits([fixture], cNames([REAL_H, REAL_C]))).toEqual([])
  })

  it('takes no value from a comment, another name or another cell', () => {
    const fixture = `// #define WIDGET_LIMIT 12
#define WIDGET_OTHER 12
static const u8 sWidgetOther[] = { 41, 40 };
static const u8 sWidgetElse[] = { 40 };`
    expect(byNameHits([fixture], cNames([REAL_H, REAL_C]))).toEqual([])
  })

  it("reads a fixture's texts together and the real ones apart", () => {
    expect(byNameHits(['enum { WIDGET_A = 5,', 'WIDGET_THIRD };'], cNames([REAL_H]))).toEqual([
      'WIDGET_THIRD',
    ])
    expect(
      byNameHits(['#define WIDGET_THIRD 6'], cNames(['enum { WIDGET_A = 5,', 'WIDGET_THIRD };'])),
    ).toEqual([])
  })
})

// Scene: a fixture module's C sits in strings and templates, some of them built around a value.
describe('sourceTexts', () => {
  it('returns every string and template of a module, a substitution as no number', () => {
    const source = [
      "const A = '#define WIDGET_LIMIT 12'",
      'const B = `enum { WIDGET_FIRST, WIDGET_SECOND = ${count}, WIDGET_THIRD }`',
      'const C = `plain ${a} and ${b} end`',
      'function d() { return `#define WIDGET_SHIFT 0x20` }',
    ].join('\n')
    const texts = sourceTexts(source)
    expect(texts[0]).toBe('#define WIDGET_LIMIT 12')
    expect(texts).toContain('#define WIDGET_SHIFT 0x20')
    expect(texts).toHaveLength(4)
    expect(byNameHits(texts, cNames([REAL_H]))).toEqual(['WIDGET_LIMIT', 'WIDGET_SHIFT'])
    expect(texts.join('\n')).not.toContain('count')
  })
})
