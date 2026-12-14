// Specs that hold the order of a spread move and of a Tera forme where a change to the rule showed
// no failure (#203): an ally and a foe in one step, Psychic Terrain before Protect, a Tera forme
// beside another Pokémon's change, and the bound of a disguise's alias.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { buildGen3Stream } from '../backend'
import { orderSpreads } from './spread-order'
import { doublesSceneOf, textOf, withoutAvatars } from '../testing'

const lines = (...log: string[]) => textOf(doublesSceneOf(...log)).slice(1)

describe('the ally and the foes in one step of a spread move', () => {
  const QUAKE = '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar|[spread] p2a'
  const HIT = '|-damage|p2a: Tyranitar|50/100'

  // Scene: a Gen 4 Earthquake; Skarmory (ally) and Zapdos (right foe) are both immune; the log
  // names the foe first. The game takes the ally before the foes in a step.
  it('tell of the ally before the foe in the same step', () => {
    expect(lines(QUAKE, '|-immune|p2b: Zapdos', '|-immune|p1b: Skarmory', HIT)).toEqual([
      "It doesn't affect Skarmory…",
      "It doesn't affect the opposing Zapdos…",
    ])
  })

  // Scene: Skarmory's side has Wide Guard up, Zapdos protects itself; the log names the foe first.
  it('tell of the ally behind its Wide Guard before the foe behind Protect', () => {
    expect(
      lines(
        QUAKE,
        '|-activate|p2b: Zapdos|move: Protect',
        '|-activate|p1b: Skarmory|move: Wide Guard',
        HIT,
      ),
    ).toEqual(['Skarmory protected itself!', 'The opposing Zapdos protected itself!'])
  })

  // Scene: Psychic Terrain keeps the right foe from a priority spread move, the left foe protects.
  it('tell of Psychic Terrain before Protect, whatever their slots', () => {
    expect(
      lines(
        '|move|p1a: Dugtrio|Quick Attack|p1b: Skarmory|[spread] p1b',
        '|-activate|p2a: Tyranitar|move: Protect',
        '|-activate|p2b: Zapdos|move: Psychic Terrain',
        '|-damage|p1b: Skarmory|50/100',
      ),
    ).toEqual([
      'The opposing Zapdos is protected by the Psychic Terrain!',
      'The opposing Tyranitar protected itself!',
    ])
  })
})

const INTRO = [
  '|gen|9',
  '|gametype|doubles',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|teamsize|p1|2',
  '|teamsize|p2|2',
  '|start',
  '|switch|p1a: Ogerpon|Ogerpon, L50, F|100/100',
  '|switch|p1b: Necrozma|Necrozma-Dusk-Mane, L50|100/100',
  '|switch|p2a: Ogerpon|Ogerpon, L50, F|100/100',
  '|switch|p2b: Zapdos|Zapdos, L50|100/100',
  '|turn|1',
]

/** The ops of a log after the intro, with the text of a PRINT as a string. */
function opsOf(...log: string[]) {
  const script = withoutAvatars(buildBattleScript(`${[...INTRO, ...log].join('\n')}\n`))
  return buildGen3Stream(script)
    .instructions.filter(({ line }) => line >= INTRO.length)
    .map(({ instruction }) => (instruction.op === 'print' ? instruction.text : instruction))
}

/** What follows "storing energy" in the ops: the op that comes right after its PRINT. */
const afterStoring = (ops: ReturnType<typeof opsOf>, who: string) => {
  const at = ops.findIndex((op) => op === `${who} is storing energy!`)
  return ops[at + 1]
}

describe('the Tera forme that plays between "storing energy" and the Tera animation', () => {
  // Scene: Alice's Ogerpon terastallizes; the next line is the change of Bob's Ogerpon, another
  // Pokémon, whose own Terastallization came before. It plays at its own line, not here.
  it("is the same Pokémon's change and no other's", () => {
    const ops = opsOf(
      '|-terastallize|p2a: Ogerpon|Fire',
      '|detailschange|p2a: Ogerpon|Ogerpon-Hearthflame-Tera, F, tera:Fire',
      '|-terastallize|p1a: Ogerpon|Water',
      '|detailschange|p2a: Ogerpon|Ogerpon-Cornerstone-Tera, F, tera:Rock',
    )

    expect(afterStoring(ops, 'Ogerpon')).toEqual(expect.objectContaining({ op: 'tera' }))
  })

  // Scene: the Pokémon that terastallizes then changes by another scene, an Ultra Burst.
  it('is a change by the scene tera and no other', () => {
    const ops = opsOf(
      '|-terastallize|p1b: Necrozma|Psychic',
      '|detailschange|p1b: Necrozma|Necrozma-Ultra, L50',
    )

    expect(afterStoring(ops, 'Necrozma')).toEqual(expect.objectContaining({ op: 'tera' }))
  })
})

describe("a disguise's alias in the order of a spread move", () => {
  // Scene: Zoroark stands as Zapdos at the left foe and takes the hit. A line before its Illusion
  // ends that names the real Zoroark is not the disguise's: the alias counts from the replace on.
  it('maps the real Pokémon to its disguise from the replace on, not before', () => {
    const log = [
      '|gen|5',
      '|gametype|doubles',
      '|player|p1|Alice|1|',
      '|player|p2|Bob|2|',
      '|teamsize|p1|2',
      '|teamsize|p2|3',
      '|start',
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
      '|switch|p1b: Skarmory|Skarmory, M|100/100',
      '|switch|p2a: Zapdos|Zapdos|100/100',
      '|switch|p2b: Tyranitar|Tyranitar, M|100/100',
      '|turn|1',
      '|move|p1a: Dugtrio|Earthquake|p2a: Zapdos|[spread] p2a,p2b',
      '|-damage|p2a: Zapdos|0 fnt',
      '|-damage|p2b: Tyranitar|50/100',
      '|-damage|p2b: Tyranitar|40/100',
      '|replace|p2a: Zoroark|Zoroark, M',
      '|-end|p2a: Zoroark|Illusion',
      '|faint|p2a: Zoroark',
    ]
    const built = buildBattleScript(`${log.join('\n')}\n`)
    const real = built.events.find((event) => event.kind === 'replace')?.who
    const events = built.events.map((event) =>
      event.kind === 'damage' && event.line === 15 && real !== undefined
        ? { ...event, who: real }
        : event,
    )
    const { spreads } = orderSpreads({ ...built, events })
    const [order] = [...spreads.values()]

    expect(order?.targets[0]?.map((event) => event.line)).toEqual([13, 16, 17, 18])
    expect(order?.targets[1]?.map((event) => event.line)).toEqual([14])
  })
})
