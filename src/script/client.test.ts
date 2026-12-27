// The client lists a Pokémon twice when Illusion shows it twice and then drops one of the two. A
// team member keeps its index all the same (#157).
import { Pokemon } from '@pkmn/client'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from './build'
import { shownSpeciesOf, teamIndexOf } from './client'
import { AlikeRefusal } from './errors'
import type { BattleScript, ScriptEvent } from './events'

const PLAYERS = ['|player|p1|Alice|1|', '|player|p2|Bob|2|']
const CLAUSE = '|rule|Species Clause: Limit one of each Pokemon'
const FOE = '|switch|p1a: Gliscor|Gliscor, M|100/100'

const build = (...lines: string[]) => buildBattleScript(`${[...PLAYERS, ...lines].join('\n')}\n`)

const preview = (...species: string[]) => [
  '|clearpoke',
  '|poke|p1|Gliscor, M|item',
  ...species.map((name) => `|poke|p2|${name}|item`),
  '|teampreview',
]

/** The names of Bob's team. */
const bobs = (script: BattleScript) => script.teams.far.map(({ name }) => name)

/** What happened to Bob's Pokémon, each by the name its event finds in the team. */
function storyOf(script: BattleScript): string[] {
  const told = (event: ScriptEvent): string[] => {
    if (event.kind !== 'switchIn' && event.kind !== 'faint' && event.kind !== 'replace') return []
    const { side, index } = event.who
    return side === 'far' ? [`${event.kind} ${String(script.teams.far[index]?.name)}`] : []
  }
  return script.events.flatMap(told)
}

describe('a team member after its disguise fainted', () => {
  // Scene: Bob's Zoroark faints as Terrakion, and no line ends the disguise.
  const faints = [
    '|switch|p2a: Terrakion|Terrakion|1/100',
    '|faint|p2a: Terrakion',
    '|switch|p2a: Toxicroak|Toxicroak, M|100/100',
    '|switch|p2a: Terrakion|Terrakion|100/100',
  ]
  const told = ['switchIn Terrakion', 'faint Terrakion', 'switchIn Toxicroak', 'switchIn Terrakion']

  it('keeps its index, and so do the members after it', () => {
    const team = preview('Zoroark, M', 'Terrakion', 'Toxicroak, M')
    const script = build('|gen|5', CLAUSE, ...team, '|start', FOE, ...faints)

    expect(script.teams.far.map(({ species }) => species)).toEqual([
      'Zoroark',
      'Terrakion',
      'Toxicroak',
    ])
    expect(storyOf(script)).toEqual(told)
  })

  it('keeps it without Team Preview', () => {
    const script = build('|gen|5', CLAUSE, '|start', FOE, ...faints)

    expect(bobs(script)).toEqual(['Terrakion', 'Toxicroak'])
    expect(storyOf(script)).toEqual(told)
  })

  it('keeps it in a full team without the Species Clause', () => {
    const team = preview('Zoroark, M', 'Terrakion', 'Toxicroak, M')
    const script = build('|gen|5', '|teamsize|p2|3', ...team, '|start', FOE, ...faints)

    expect(script.teams.far).toHaveLength(3)
    expect(storyOf(script)).toEqual(told)
  })

  // Scene: the client looks for the real Zoroark and takes Dragonite for it.
  it('adds no member for a Pokémon that comes in later', () => {
    const team = preview('Dragonite, M', 'Zoroark-Hisui, M', 'Terrakion', 'Toxicroak, M')
    const script = build(
      ...['|gen|9', CLAUSE, ...team, '|start', FOE, ...faints],
      '|switch|p2a: Dragonite|Dragonite, M|100/100',
    )

    expect(script.teams.far).toHaveLength(4)
    expect(storyOf(script)).toEqual([...told, 'switchIn Dragonite'])
  })
})

// Scene: Bob's Zoroark ends its disguise as Terrakion, and the real Terrakion faints. Then Zoroark
// comes in as Terrakion again. The game has neither the Species Clause nor Team Preview.
it('takes a Pokémon alike for the same team member from Gen 5 on', () => {
  const script = build(
    ...['|gen|9', '|teamsize|p2|3', '|start', FOE],
    '|switch|p2a: Terrakion|Terrakion|100/100',
    '|replace|p2a: Zoroark|Zoroark, M',
    '|switch|p2a: Terrakion|Terrakion|50/100',
    '|faint|p2a: Terrakion',
    '|switch|p2a: Terrakion|Terrakion|100/100',
    '|switch|p2a: Skarmory|Skarmory, M|100/100',
  )

  expect(bobs(script)).toEqual(['Terrakion', 'Zoroark', 'Skarmory'])
  expect(storyOf(script)).toEqual([
    'switchIn Terrakion',
    'replace Zoroark',
    'switchIn Terrakion',
    'faint Terrakion',
    'switchIn Terrakion',
    'switchIn Skarmory',
  ])
})

// Scene: Bob's Zoroark terastallizes as Terrakion and goes back, then the real one comes in.
it('keeps the index of a team member whose disguise terastallized', () => {
  const script = build(
    ...['|gen|9', CLAUSE, '|start', FOE],
    '|switch|p2a: Terrakion|Terrakion|100/100',
    '|-terastallize|p2a: Terrakion|Fire',
    '|switch|p2a: Toxicroak|Toxicroak, M|100/100',
    '|switch|p2a: Terrakion|Terrakion|100/100',
    '|switch|p2a: Toxicroak|Toxicroak, M|100/100',
    '|switch|p2a: Terrakion|Terrakion, tera:Fire|100/100',
  )

  expect(bobs(script)).toEqual(['Terrakion', 'Toxicroak'])
})

// Scene (#258): Morpeko turns Hangry and Terastallizes, which keeps the forme for good. No line
// says so: its next switch line names the forme that only battle brings.
describe('a Morpeko that terastallized while Hangry', () => {
  const comesBack = (place: string) => [
    `|switch|${place}: Morpeko|Morpeko, L88, F|100/100`,
    `|-formechange|${place}: Morpeko|Morpeko-Hangry||[from] ability: Hunger Switch`,
    `|-terastallize|${place}: Morpeko|Electric`,
    `|switch|${place}: Skarmory|Skarmory, M|100/100`,
    `|switch|${place}: Morpeko|Morpeko-Hangry, L88, F, tera:Electric|100/100`,
  ]
  const back = { kind: 'switchIn', who: { index: 0 } }

  it.each(['near', 'far'] as const)('comes back as the same team member (%s)', (side) => {
    const [place, foe] = side === 'near' ? ['p1a', 'p2a'] : ['p2a', 'p1a']
    const script = build('|gen|9', '|start', FOE.replace('p1a', foe), ...comesBack(place))

    expect(script.teams[side].map(({ species }) => species)).toEqual(['Morpeko', 'Skarmory'])
    expect(script.events.at(-1)).toMatchObject(back)
  })

  it('keeps its entry of Team Preview', () => {
    const team = preview('Skarmory, M', 'Morpeko, L88, F')
    const script = build('|gen|9', CLAUSE, ...team, '|start', FOE, ...comesBack('p2a'))

    expect(bobs(script)).toEqual(['Skarmory', 'Morpeko'])
    expect(script.events.at(-1)).toMatchObject({ who: { index: 1 } })
  })

  // Scene: it faints, which turns it back, and Revival Blessing brings it in once more.
  it('stays the same one after it fainted', () => {
    const script = build(
      ...['|gen|9', '|start', FOE, ...comesBack('p2a'), '|faint|p2a: Morpeko'],
      '|detailschange|p2: Morpeko|Morpeko, L88, F|[silent]',
      '|switch|p2a: Skarmory|Skarmory, M|100/100',
      '|-heal|p2: Morpeko|50/100|[from] move: Revival Blessing',
      '|switch|p2a: Morpeko|Morpeko, L88, F|50/100',
    )

    expect(bobs(script)).toEqual(['Morpeko', 'Skarmory'])
    expect(script.events.at(-1)).toMatchObject(back)
  })

  it('comes back in its own forme as well', () => {
    const [enters = '', , ...others] = comesBack('p2a')
    const lines = [enters, ...others.map((line) => line.replace('Morpeko-Hangry', 'Morpeko'))]
    expect(bobs(build('|gen|9', '|start', FOE, ...lines))).toEqual(['Morpeko', 'Skarmory'])
  })

  it('is another Pokémon where the level differs', () => {
    const lines = comesBack('p2a').with(4, '|switch|p2a: Morpeko|Morpeko-Hangry, L90, F|100/100')
    expect(bobs(build('|gen|9', '|start', FOE, ...lines))).toHaveLength(3)
  })
})

// Scene: two Blissey alike; the first one fainted, so the second one is another Pokémon.
it('tells two Pokémon with the same name apart without the Species Clause', () => {
  const script = build(
    ...['|gen|3', '|start', FOE],
    '|switch|p2a: Blissey|Blissey, F|100/100',
    '|faint|p2a: Blissey',
    '|switch|p2a: Blissey|Blissey, F|100/100',
  )

  expect(bobs(script)).toEqual(['Blissey', 'Blissey'])
  expect(script.events.at(-1)).toMatchObject({ kind: 'switchIn', who: { side: 'far', index: 1 } })
})

describe('a disguise beside the Pokémon it copies in a double', () => {
  // Scene: Bob's Zoroark stands on the right as Pelipper when the real one comes in on the left.
  const script = build(
    ...['|gen|5', '|gametype|doubles', CLAUSE, '|start', FOE],
    '|switch|p2a: Lucario|Lucario, F|100/100',
    '|switch|p2b: Pelipper|Pelipper, M|100/100',
    '|switch|p2a: Pelipper|Pelipper, M|100/100',
    '|move|p2b: Pelipper|Extrasensory|p1a: Gliscor',
    '|replace|p2b: Zoroark|Zoroark, M',
    '|faint|p2a: Pelipper',
  )

  it('shares the index of the Pokémon it copies, each in its own position', () => {
    expect(bobs(script)).toEqual(['Lucario', 'Pelipper', 'Zoroark'])
    expect(script.events.slice(-4)).toMatchObject([
      { kind: 'switchIn', who: { index: 1, position: 'left' }, replaces: { index: 0 } },
      { kind: 'move', user: { index: 1, position: 'right' } },
      { kind: 'replace', who: { index: 2 }, replaces: { index: 1, position: 'right' } },
      { kind: 'faint', who: { index: 1, position: 'left' } },
    ])
  })
})

describe('two alike in Team Preview', () => {
  const team = [...preview('Blissey, F', 'Blissey, F', 'Skarmory, M'), '|teamsize|p2|3']

  const second = [
    '|switch|p2a: Blissey|Blissey, F|100/100',
    '|faint|p2a: Blissey',
    '|switch|p2a: Blissey|Blissey, F|100/100',
  ]

  // Scene: Bob's two Blissey carry no nickname; the second comes in after the first fainted. Team
  // Preview shows the whole team and no member can have Illusion, so the log shows no third.
  it('plays the second as its own team member where no member can have Illusion (#199)', () => {
    const script = build(...['|gen|7', ...team, '|start', FOE], ...second)

    expect(bobs(script)).toEqual(['Blissey', 'Blissey', 'Skarmory'])
    expect(script.events.at(-1)).toMatchObject({ kind: 'switchIn', who: { side: 'far', index: 1 } })
  })

  // Scene: Bob's team holds a Zoroark, whose disguise could show the fainted Blissey again.
  it('refuses the second by name where a member can have Illusion', () => {
    const log = [
      ...[
        '|gen|7',
        ...preview('Blissey, F', 'Blissey, F', 'Zoroark, M'),
        '|teamsize|p2|3',
        '|start',
        FOE,
      ],
      ...second,
    ]

    expect(() => build(...log)).toThrow(AlikeRefusal)
    expect(() => build(...log)).toThrow(
      /^line 15: two Pokémon of one team show the same name and details/,
    )
  })

  // Scene: the log shows two of a team of six; Team Preview does not show the whole team.
  it('refuses the second by name where Team Preview is off', () => {
    const log = [
      ...['|gen|7', ...preview('Blissey, F', 'Blissey, F', 'Skarmory, M'), '|teamsize|p2|6'],
      ...['|start', FOE, ...second],
    ]

    expect(() => build(...log)).toThrow(AlikeRefusal)
  })

  // Scene: the format has the Species Clause, which the client enforces by dropping one of two.
  it('refuses the second by name under the Species Clause', () => {
    const log = [...['|gen|7', CLAUSE, ...team, '|start', FOE], ...second]

    expect(() => build(...log)).toThrow(AlikeRefusal)
  })

  // Scene: both Blissey stand side by side in a double.
  it('plays the second beside the first in a double', () => {
    const script = build(
      ...['|gen|7', '|gametype|doubles', ...team, '|start', FOE],
      '|switch|p2a: Blissey|Blissey, F|100/100',
      '|switch|p2b: Blissey|Blissey, F|100/100',
    )

    expect(script.events.at(-1)).toMatchObject({
      kind: 'switchIn',
      who: { side: 'far', index: 1, position: 'right' },
    })
  })

  // Scene: the same, but each Blissey has a nickname of its own.
  it('tells them apart by their nicknames', () => {
    const script = build(
      ...['|gen|7', ...team, '|start', FOE],
      '|switch|p2a: Joy|Blissey, F|100/100',
      '|faint|p2a: Joy',
      '|switch|p2a: Luck|Blissey, F|100/100',
    )

    expect(script.events.at(-1)).toMatchObject({ kind: 'switchIn', who: { side: 'far', index: 1 } })
  })
})

// Scene (#261): a custom game gives each member a level of its own. Bob's Zoroark poses as the last
// member and shows that one's details at its own level.
describe('a disguise at another level than the Pokémon it copies', () => {
  const team = (copied: string) =>
    preview('Zoroark, L50, M', 'Terrakion', 'Toxicroak, M', 'Skarmory, M', 'Lucario, F', copied)
  const comesIn = (details: string) =>
    `|switch|p2a: ${details.split(',', 1)[0] ?? ''}|${details}|100/100`
  const ends = '|replace|p2a: Zoroark|Zoroark, L50, M'
  const indexed = (script: BattleScript) =>
    script.events.flatMap((event) =>
      'who' in event && event.who.side === 'far'
        ? [`${event.kind} ${String(event.who.index)}`]
        : [],
    )

  it('takes the entry of the one it copies after that one showed', () => {
    const lines = ['Mew, L80', 'Terrakion', 'Mew, L50'].map(comesIn)
    const script = build('|gen|9', ...team('Mew, L80'), '|start', FOE, ...lines, ends)

    expect(script.teams.far).toHaveLength(6)
    expect(indexed(script)).toEqual(['switchIn 5', 'switchIn 1', 'switchIn 5', 'replace 0'])
  })

  it.each([
    ['Mew, L80', 'Mew, L50', 'Mew, L80'],
    ['Mew, L80', 'Mew', 'Mew, L80'],
    ['Mew', 'Mew, L50', 'Mew'],
    ['Mew, L80', 'Mew, L50, shiny', 'Mew, L80, shiny'],
    ['Urshifu-*, L80', 'Urshifu-Rapid-Strike, L50', 'Urshifu-Rapid-Strike, L80'],
  ])('takes the entry of %s in Team Preview for %s', (copied, shows, later) => {
    const lines = ['Terrakion', shows].map(comesIn)
    const script = build(
      ...['|gen|9', ...team(copied), '|start', FOE, ...lines, ends],
      ...[comesIn(later)],
    )

    expect(script.teams.far).toHaveLength(6)
    expect(indexed(script).slice(-3)).toEqual(['switchIn 5', 'replace 0', 'switchIn 5'])
  })

  it('leaves two real members of one species apart in a team without Illusion', () => {
    const mews = preview('Mew, L80', 'Mew, L50')
    const lines = ['Mew, L80', 'Mew, L50'].map(comesIn)
    const script = build('|gen|9', '|teamsize|p2|2', ...mews, '|start', FOE, ...lines)

    expect(indexed(script)).toEqual(['switchIn 0', 'switchIn 1'])
  })

  it('leaves a team without Team Preview as it was', () => {
    const lines = [comesIn('Mew, L80'), ends, comesIn('Mew, L50')]
    const script = build('|gen|9', '|start', FOE, ...lines)

    expect(script.teams.far).toHaveLength(3)
  })
})

// Scene: Blissey stands in the team twice, as two Pokémon alike can without the Species Clause.
// Skarmory is the third one in a team of two, and the client drops a Blissey for it.
it('refuses a log whose team grows past its size', () => {
  const log = [
    ...['|gen|3', '|teamsize|p2|2', '|start', FOE],
    '|switch|p2a: Blissey|Blissey, F|100/100',
    '|faint|p2a: Blissey',
    '|switch|p2a: Blissey|Blissey, F|100/100',
    '|switch|p2a: Skarmory|Skarmory, M|100/100',
  ]

  expect(() => build(...log)).toThrow(/^line 10: the client cannot follow ".*Skarmory, M/)
})

// Scene: National Dex plays Gen 9 with Kartana and Mega Scizor, which Scarlet and Violet lack.
it.each([
  { what: 'Roost', lines: ['|-singleturn|p1a: Scizor|move: Roost'] },
  { what: 'Transform', lines: ['|-transform|p2a: Ditto|p1a: Scizor'] },
])('follows $what with a Pokémon the generation lacks', ({ lines }) => {
  const script = build(
    ...['|gen|9', '|tier|[Gen 9] National Dex', '|start'],
    '|switch|p1a: Scizor|Scizor-Mega, M|100/100',
    '|switch|p2a: Ditto|Ditto|100/100',
    ...lines,
  )

  expect(script.teams.near[0]?.species).toBe('Scizor-Mega')
})

it('gives no team index and no species to a Pokémon outside the teams', () => {
  const stranger = Object.create(Pokemon.prototype) as Pokemon

  expect(() => teamIndexOf(stranger)).toThrow('no team index')
  expect(() => shownSpeciesOf(stranger)).toThrow('shown no species')
})
