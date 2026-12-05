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
