// A replay's real HP in the stream (#218): the tables hold each Pokémon's first logged maximum, and
// MAX_HP carries a later one ahead of the op that shows it. What a Dynamax and a form change bring
// stands in max-hp-changes.test.ts, what a disguised Zoroark does in max-hp-disguise.test.ts.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { translate } from './index'
import {
  HEAD,
  CRADILY,
  APPLETUN,
  TOXAPEX,
  SINGLE,
  DOUBLE,
  battle,
  opsOf,
  single,
  double,
  maxHp,
  hp,
  switchIn,
  withdraw,
  DYNAMAX,
  PAUSE,
} from './max-hp-testing'

describe('the tables of a replay with real HP', () => {
  it('hold the first maximum the log gives each Pokémon, and the leads their real HP', () => {
    const { parties, instructions } = battle(8, SINGLE, [TOXAPEX, '|-damage|p2a: Toxapex|9/206'])

    expect(parties.near[0]?.maxHp).toBe(291)
    expect(parties.far.map((mon) => mon?.maxHp)).toEqual([300, 206, ...Array<undefined>(4)])
    const sent = instructions.flatMap(({ instruction }) =>
      instruction.op === 'sendOut' ? [[instruction.side, instruction.hp]] : [],
    )
    expect(sent).toEqual([
      ['far', 300],
      ['near', 291],
    ])
  })

  it('show the HP numbers where the near side has real HP', () => {
    const percent = '|switch|p1a: Cradily|Cradily, L87, M|100/100'
    const far = '|switch|p2a: Appletun|Appletun, L86, F|100/100'
    const flag = (near: string, other: string) => battle(8, ['|start', near, other], []).hpNumbers

    expect(flag(CRADILY, far)).toBe(true)
    expect(flag(percent, APPLETUN)).toBeUndefined()
    expect(flag(percent, far)).toBeUndefined()
  })
})

describe('a log with real HP on one side alone', () => {
  it('plays that side on its maximum and the other on 100', () => {
    const { parties, ...rest } = battle(
      8,
      ['|start', CRADILY, '|switch|p2a: Appletun|Appletun, L86, F|48/48'],
      ['|-damage|p1a: Cradily|97/291', '|-damage|p2a: Appletun|24/48'],
    )

    expect([parties.near[0]?.maxHp, parties.far[0]?.maxHp]).toEqual([291, 100])
    const bars = opsOf({ parties, ...rest }).filter(({ op }) => op !== 'hit')
    expect(bars).toEqual([hp('near', 97), hp('far', 50)])
  })
})

describe('an entry with another maximum than the party slot holds', () => {
  // The log names a disguised Zoroark Cradily, so Cradily's slot takes 219 with it.
  it('writes MAX_HP for its position right before the SWITCH_IN', () => {
    expect(
      single('|switch|p1a: Regice|Regice|219/219', '|drag|p1a: Cradily|Cradily, L87, M|100/219'),
    ).toEqual([
      withdraw('near'),
      switchIn('near', 1, 219),
      withdraw('near'),
      maxHp('near', 0, 219, 100),
      switchIn('near', 0, 100),
    ])
  })

  it('writes none for an entry on the maximum it had', () => {
    expect(single(TOXAPEX, '|drag|p2a: Appletun|Appletun, L86, F|12/300')).toEqual([
      withdraw('far'),
      switchIn('far', 1, 206),
      withdraw('far'),
      switchIn('far', 0, 12),
    ])
  })

  // Both leads show Latios: the party slot takes each one's maximum before its SEND_OUT.
  it('writes it before a SEND_OUT, in a double whose leads share a slot', () => {
    const leads = ['|start', ...DOUBLE.slice(1)]
    leads[2] = '|switch|p1b: Latios|Latios, M|219/219'
    const { parties, instructions } = translate(
      buildBattleScript(['|gen|5', '|gametype|doubles', ...HEAD, ...leads, ''].join('\n')),
    )
    const near = instructions.flatMap(({ instruction }) =>
      (instruction.op === 'maxHp' || instruction.op === 'sendOut') &&
      instruction.side.startsWith('near')
        ? [instruction]
        : [],
    )

    expect(parties.near[0]?.maxHp).toBe(301)
    expect(near).toEqual([
      maxHp('nearRight', 0, 219, 219),
      { op: 'sendOut', side: 'nearRight', slot: 0, hp: 219, status: 'none' },
      maxHp('near', 0, 301, 301),
      { op: 'sendOut', side: 'near', slot: 0, hp: 301, status: 'none' },
    ])
  })
})

describe('any other HP line with a new maximum', () => {
  it('writes MAX_HP before its HP, with the HP it had on the new maximum', () => {
    const scene = single('|-damage|p1a: Cradily|97/291', '|-damage|p1a: Cradily|100/582')

    expect(scene.filter(({ op }) => op !== 'hit')).toEqual([
      hp('near', 97),
      maxHp('near', 0, 582, 194),
      hp('near', 100),
    ])
  })

  it('writes it before a silent heal that stands apart from its change', () => {
    expect(single('|-heal|p1a: Cradily|582/582|[silent]')).toEqual([
      maxHp('near', 0, 582, 582),
      hp('near', 582),
    ])
  })

  it('writes MAX_HP for the one bar of a spread move that hits a single Pokémon', () => {
    const scene = double(
      '|move|p1a: Latios|Earthquake|p2a: Tyranitar|[spread] p2a,p1b',
      '|-immune|p1b: Skarmory',
      '|-immune|p2b: Zapdos',
      '|-damage|p2a: Tyranitar|300/682',
    )

    expect(scene.filter(({ op }) => op === 'maxHp' || op === 'hp')).toEqual([
      maxHp('far', 0, 682, 682),
      hp('far', 300),
    ])
  })

  it('scales the HP onto the held maximum inside a TOGETHER, where no other op may stand', () => {
    const scene = double(
      '|move|p1a: Latios|Surf|p2a: Tyranitar|[spread] p2a,p2b',
      '|-damage|p2a: Tyranitar|341/682',
      '|-damage|p2b: Zapdos|100/321',
      '|-damage|p2a: Tyranitar|300/682|[from] Leech Seed|[of] p1a: Latios',
    )
    const from = scene.findIndex(({ op }) => op === 'hp')

    expect(scene[from - 1]).toEqual({ op: 'together', count: 2 })
    expect(scene.slice(from, from + 2)).toEqual([hp('far', 171), hp('farRight', 100)])
    const numbers = scene.filter(({ op }) => op === 'maxHp' || op === 'hp')
    expect(numbers.slice(2)).toEqual([maxHp('far', 0, 682, 342), hp('far', 300)])
  })
})

describe('what keeps its maximum', () => {
  it('follows two Pokémon that change places with Ally Switch', () => {
    const scene = double(
      '|move|p1a: Latios|Ally Switch|p1a: Latios',
      '|swap|p1a: Latios|1|[from] move: Ally Switch',
      '|-damage|p1b: Latios|200/301',
      '|-damage|p1a: Skarmory|100/271',
    )

    expect(scene.filter(({ op }) => op === 'hp' || op === 'maxHp')).toEqual([
      hp('nearRight', 200),
      hp('near', 100),
    ])
  })

  it('follows a Dynamaxed Pokémon through Ally Switch to its usual maximum', () => {
    const scene = opsOf(
      battle(8, DOUBLE, [
        '|-start|p1a: Latios|Dynamax|',
        '|-heal|p1a: Latios|602/602|[silent]',
        '|move|p1b: Skarmory|Ally Switch|p1b: Skarmory',
        '|swap|p1b: Skarmory|0|[from] move: Ally Switch',
        '|-damage|p1b: Latios|0 fnt',
        '|faint|p1b: Latios',
      ]),
    )

    expect(scene.slice(-4)).toEqual([
      maxHp('nearRight', 0, 301, 0),
      { op: 'dynamaxEnd', side: 'nearRight' },
      PAUSE,
      { op: 'faint', side: 'nearRight' },
    ])
  })

  it('brings a revived Pokémon back at its real HP', () => {
    const scene = opsOf(
      battle(9, SINGLE, [
        '|-damage|p1a: Cradily|0 fnt',
        '|faint|p1a: Cradily',
        '|switch|p1a: Pawmot|Pawmot, M|281/281',
        '|-heal|p1: Cradily|145/291|[from] move: Revival Blessing',
        '|switch|p1a: Cradily|Cradily, L87, M|145/291',
      ]),
    )

    expect(scene.slice(-2)).toEqual([withdraw('near'), switchIn('near', 0, 145)])
    // One on the bench, at the revival (#231), and none at its entry.
    expect(scene.filter(({ op }) => op === 'maxHp')).toEqual([maxHp('near', 0, 291, 145)])
  })

  it('leaves a transformed Ditto its own', () => {
    const scene = single(
      '|switch|p1a: Ditto|Ditto|247/247',
      '|-transform|p1a: Ditto|p2a: Appletun',
      '|-damage|p1a: Ditto|100/247',
    )

    expect(scene.at(-1)).toEqual(hp('near', 100))
    expect(scene.filter(({ op }) => op === 'maxHp')).toEqual([])
  })

  it("plays a Let's Go battle's real HP", () => {
    const { parties, hpNumbers } = battle(
      7,
      [
        "|tier|[Gen 7 Let's Go] Random Battle",
        '|start',
        '|switch|p1a: Pikachu|Pikachu-Starter, M|221/221',
        '|switch|p2a: Eevee|Eevee-Starter, F|281/281',
      ],
      [],
    )

    expect([parties.near[0]?.maxHp, parties.far[0]?.maxHp, hpNumbers]).toEqual([221, 281, true])
  })
})

// The game holds a live battle's instructions already, so nothing may look ahead to a later line.
describe('a live battle', () => {
  it('writes no MAX_HP and leaves the numbers to its start, whatever the log carries', () => {
    const log = ['|gen|8', ...HEAD, ...SINGLE, ...DYNAMAX, '|-damage|p1a: Cradily|291/582', '']
    const script = buildBattleScript(log.join('\n'))
    const { instructions, parties, hpNumbers } = translate(script, { nearMaxHp: [291], live: true })
    const hps = instructions.flatMap(({ instruction }) =>
      instruction.op === 'hp' ? [instruction.hp] : [],
    )

    expect(instructions.map(({ instruction }) => instruction.op)).not.toContain('maxHp')
    expect([hpNumbers, parties.far[0]?.maxHp]).toEqual([undefined, 100])
    expect(hps).toEqual([291, 146])
  })
})
