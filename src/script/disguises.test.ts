// The log calls a Pokémon that fainted or sits out by its own name, whatever disguise it or another
// one showed (#163).
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from './build'
import { eventsAt } from './testing'

const START = [
  '|gen|5',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|teamsize|p1|3',
  '|teamsize|p2|3',
]
const PREVIEW = [
  '|clearpoke',
  '|poke|p1|Regice|item',
  '|poke|p2|Zoroark, M|item',
  '|poke|p2|Sharpedo, M|item',
  '|teampreview',
]
const LEADS = [
  '|start',
  '|switch|p1a: Regice|Regice|100/100',
  '|switch|p2a: Sharpedo|Sharpedo, M|100/100',
]

const SEEN_BY = [
  { near: 'p1', side: 'far' },
  { near: 'p2', side: 'near' },
] as const

describe.each(SEEN_BY)('a disguised Zoroark that fainted, seen by $near', ({ near, side }) => {
  // Scene: Bob's Zoroark faints as Sharpedo by its own Memento, and Alice's move finds nobody.
  const faints = ['|move|p2a: Sharpedo|Memento|p1a: Regice', '|faint|p2a: Sharpedo']
  const build = (intro: readonly string[], move: string) =>
    buildBattleScript([...intro, ...LEADS, ...faints, move].join('\n'), near)

  it.each([
    { what: 'in a battle without Team Preview', intro: START, index: 0 },
    { what: 'that Team Preview showed', intro: [...START, ...PREVIEW], index: 1 },
  ])('is the target $what, under its name in the script', ({ intro, index }) => {
    const script = build(intro, '|move|p1a: Regice|Ice Beam|p2: Zoroark|[notarget]')

    expect(script.teams[side][index]?.name).toBe('Sharpedo')
    expect(script.events.at(-1)).toMatchObject({
      kind: 'move',
      notarget: true,
      target: { side, index },
    })
  })

  it.each([
    { kind: 'move', line: '|move|p1a: Regice|Stealth Rock|p2: Zoroark' },
    { kind: 'prepare', line: '|-prepare|p1a: Regice|Fly|p2: Zoroark' },
    { kind: 'anim', line: '|-anim|p1a: Regice|Solar Beam|p2: Zoroark' },
  ])('is the target of "$line"', ({ kind, line }) => {
    expect(build(START, line).events.at(-1)).toMatchObject({ kind, target: { side, index: 0 } })
  })

  it.each(['p2a: Zoroark', 'p1: Zoroark'])('is not "%s"', (target) => {
    const move = `|move|p1a: Regice|Ice Beam|${target}|[notarget]`

    expect(() => build(START, move)).toThrow(`no Pokémon "${target}" has appeared`)
  })
})

describe.each(SEEN_BY)('a double with two faints, seen by $near', ({ near, side }) => {
  // Scene (R46): Bob's disguised Zoroark faints on the left as Dragonite, then Weezing on the
  // right; Alice's move finds both places empty and the log names "p2: Zoroark". Showdown aims
  // at the first empty place, which holds Dragonite's entry.
  const faints = [
    '|move|p2a: Dragonite|Memento|p1a: Regice',
    '|faint|p2a: Dragonite',
    '|move|p2b: Weezing|Memento|p1a: Regice',
    '|faint|p2b: Weezing',
  ]
  const build = (fainted: readonly string[], move: string) =>
    buildBattleScript(
      [
        ...START.slice(0, 1),
        '|gametype|doubles',
        ...START.slice(1),
        '|start',
        '|switch|p1a: Regice|Regice|100/100',
        '|switch|p1b: Steelix|Steelix, M|100/100',
        '|switch|p2a: Dragonite|Dragonite, M|100/100',
        '|switch|p2b: Weezing|Weezing, M|100/100',
        ...fainted,
        move,
      ].join('\n'),
      near,
    )

  it.each([
    { order: 'the right one last', fainted: faints },
    { order: 'the left one last', fainted: [...faints.slice(2), ...faints.slice(0, 2)] },
  ])('aims at the left place, with $order', ({ fainted }) => {
    const script = build(fainted, '|move|p1b: Steelix|Ice Beam|p2: Zoroark|[notarget]')

    expect(script.events.at(-1)).toMatchObject({ target: { side, index: 0, position: 'left' } })
  })
})

describe.each(SEEN_BY)('Heal Bell for a Pokémon whose disguise stands, seen by $near', (seen) => {
  // Scene: Bob's Blissey is paralysed on the bench while his Zoroark stands as Blissey.
  const cured = (name: string) => {
    const lines = [
      ...START,
      ...LEADS,
      '|switch|p2a: Blissey|Blissey, F|100/100 par',
      '|switch|p2a: Sharpedo|Sharpedo, M|100/100',
      '|switch|p2a: Blissey|Blissey, F|100/100',
      '|-activate|p2a: Blissey|move: Heal Bell',
      `|-curestatus|p2: ${name}|par|[msg]`,
    ]
    return eventsAt(buildBattleScript(lines.join('\n'), seen.near), lines.length - 1)
  }

  it('cures that team member', () => {
    expect(cured('Blissey')).toMatchObject([
      { kind: 'cureStatus', who: { side: seen.side, index: 1 } },
    ])
  })

  it('refuses a name nobody has', () => {
    expect(() => cured('Blissy')).toThrow(/no Pokémon "p2: Blissy" has appeared/)
  })
})

// Scenes of #197 (R15): Bob's Zoroark stands as Bronzong and goes, and the log names what the
// disguise hid.
const HIDDEN = [
  '|gen|9',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|teamsize|p1|2',
  '|teamsize|p2|3',
  '|start',
  '|switch|p1a: Regice|Regice|100/100',
  '|switch|p2a: Bronzong|Bronzong|100/100',
]

describe('a Zoroark the log never showed', () => {
  it('has its Wish come true as the disguise that used it', () => {
    const lines = [
      ...HIDDEN,
      '|move|p2a: Bronzong|Wish|p2a: Bronzong',
      '|switch|p2a: Sharpedo|Sharpedo, M|50/100',
      '|-heal|p2a: Sharpedo|100/100|[from] move: Wish|[wisher] Zoroark',
    ]
    const script = buildBattleScript(lines.join('\n'))

    expect(eventsAt(script, lines.length - 1)).toMatchObject([
      { kind: 'heal', cause: { name: 'Wish' }, wisher: { side: 'far', index: 0 } },
    ])
  })

  it('has no wisher where the log showed no Wish', () => {
    const lines = [
      ...HIDDEN,
      '|switch|p2a: Sharpedo|Sharpedo, M|50/100',
      '|-heal|p2a: Sharpedo|100/100|[from] move: Wish|[wisher] Zoroark',
    ]
    const [heal] = eventsAt(buildBattleScript(lines.join('\n')), lines.length - 1)

    expect(heal).toMatchObject({ kind: 'heal' })
    expect(heal).not.toHaveProperty('wisher')
  })

  it('drops a Revival Blessing of a Pokémon it never showed as a state', () => {
    const lines = [
      ...HIDDEN,
      '|faint|p2a: Bronzong',
      '|-heal|p2: Zoroark|50/100|[from] move: Revival Blessing',
      '|switch|p2a: Zoroark|Zoroark, M|50/100',
    ]
    const script = buildBattleScript(lines.join('\n'))

    expect(script.dropped.at(-1)).toMatchObject({ line: lines.length - 2, reason: 'state' })
    expect(eventsAt(script, lines.length - 2)).toEqual([])
  })

  it('drops its replace after the disguise fainted under Gastro Acid as a state', () => {
    const lines = [...HIDDEN, '|faint|p2a: Bronzong', '|replace|p2a: Zoroark|Zoroark, F']
    const script = buildBattleScript(lines.join('\n'))

    expect(script.dropped.at(-1)).toMatchObject({ line: lines.length - 1, reason: 'state' })
    expect(eventsAt(script, lines.length - 1)).toEqual([])
  })
})
