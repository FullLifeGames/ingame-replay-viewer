// The targets a spread move does not hit, in the order of the game's steps (#203): Psychic Terrain,
// the Protect family, an absorbing ability, no effect, then the misses; in a step the ally, the left
// foe, the right foe (`CancelerTargetFailure`, `CancelerAccuracyCheck`, src/battle_move_resolution.c).
// Gen 3 to 6 simulators log immunity and misses before Protect, so the log's order is not the game's.
// A disguised target's end of Illusion and faint stay with its own lines.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { doublesLogOf } from '../../script/testing'
import { buildGen3Stream } from '../backend'
import { doublesSceneOf, plain, textOf } from '../testing'

// Dugtrio and Skarmory against Tyranitar and Zapdos, the move is Earthquake: Skarmory is hit.
const HIT = '|move|p1a: Dugtrio|Earthquake|p1b: Skarmory|[spread] p1b'
const DAMAGE = '|-damage|p1b: Skarmory|50/100'
const PROTECTED = (target: string) => `|-activate|${target}|move: Protect`

const NO_EFFECT_LEFT = "It doesn't affect the opposing Tyranitar…"
const PROTECTED_RIGHT = 'The opposing Zapdos protected itself!'
const AVOIDED_LEFT = 'The opposing Tyranitar avoided the attack!'
const PROTECTED_LEFT = 'The opposing Tyranitar protected itself!'
const NO_EFFECT_RIGHT = "It doesn't affect the opposing Zapdos…"

const linesOf = (...lines: string[]) => textOf(doublesSceneOf(HIT, ...lines, DAMAGE)).slice(1)

describe('the targets a spread move does not hit', () => {
  // Scene: a Gen 4 Earthquake, the left foe takes no effect, the right foe protects.
  it('tell of Protect before a type immunity', () => {
    expect(linesOf('|-immune|p2a: Tyranitar', PROTECTED('p2b: Zapdos'))).toEqual([
      PROTECTED_RIGHT,
      NO_EFFECT_LEFT,
    ])
  })

  // Records, green from the start: the side protections count to the Protect family (`GetProtectType`).
  it.each(['Wide Guard', 'Quick Guard', 'Mat Block', 'Crafty Shield'])(
    'tell of a block by %s before a type immunity',
    (guard) => {
      const block = `|-activate|p2b: Zapdos|move: ${guard}`

      expect(linesOf('|-immune|p2a: Tyranitar', block)).toEqual([PROTECTED_RIGHT, NO_EFFECT_LEFT])
    },
  )

  it('tell of Protect before a miss, whoever missed first', () => {
    expect(linesOf('|-miss|p1a: Dugtrio|p2a: Tyranitar', PROTECTED('p2b: Zapdos'))).toEqual([
      PROTECTED_RIGHT,
      AVOIDED_LEFT,
    ])
  })

  it('tell of Protect on the left foe before Protect on the right foe, whichever side uses it', () => {
    expect(linesOf(PROTECTED('p2b: Zapdos'), PROTECTED('p2a: Tyranitar'))).toEqual([
      PROTECTED_LEFT,
      PROTECTED_RIGHT,
    ])
    const far = textOf(
      doublesSceneOf(
        '|move|p2b: Zapdos|Earthquake|p2a: Tyranitar|[spread] p2a',
        PROTECTED('p1b: Skarmory'),
        PROTECTED('p1a: Dugtrio'),
        '|-damage|p2a: Tyranitar|50/100',
      ),
    ).slice(1)
    expect(far).toEqual(['Dugtrio protected itself!', 'Skarmory protected itself!'])
  })

  it('tell of an absorbing ability with its heal as one group, before a miss', () => {
    expect(
      linesOf(
        '|-miss|p1a: Dugtrio|p2a: Tyranitar',
        '|-immune|p2b: Zapdos|[from] ability: Volt Absorb',
        '|-heal|p2b: Zapdos|100/100|[from] ability: Volt Absorb|[of] p1a: Dugtrio',
      ),
    ).toEqual([NO_EFFECT_RIGHT, 'The opposing Zapdos had its HP restored.', AVOIDED_LEFT])
  })

  it('tell of an absorbing ability before a type immunity, and a type immunity before a miss', () => {
    expect(
      linesOf(
        '|-miss|p1a: Dugtrio|p1b: Skarmory',
        '|-immune|p2a: Tyranitar',
        '|-immune|p2b: Zapdos|[from] ability: Volt Absorb',
      ),
    ).toEqual([NO_EFFECT_RIGHT, NO_EFFECT_LEFT, 'Skarmory avoided the attack!'])
  })

  it('keep a berry that weakens the hit behind them', () => {
    const berry = [
      '|-enditem|p1b: Skarmory|Charti Berry|[eat]',
      '|-enditem|p1b: Skarmory|Charti Berry|[weaken]',
    ]

    expect(linesOf(...berry, '|-immune|p2a: Tyranitar', PROTECTED('p2b: Zapdos'))).toEqual([
      PROTECTED_RIGHT,
      NO_EFFECT_LEFT,
      "Skarmory's Charti Berry lessened the damage it took!",
    ])
  })

  it('come before a miss that names no target', () => {
    const lines = ['|-immune|p2a: Tyranitar', PROTECTED('p2b: Zapdos')]

    expect(linesOf('|-miss|p1a: Dugtrio', ...lines)).toEqual([
      PROTECTED_RIGHT,
      NO_EFFECT_LEFT,
      "Dugtrio's attack missed!",
    ])
  })
})

// The Zoroark of these scenes stands as Zapdos, whose name the log keeps for the disguise.
const INTRO = [
  '|gen|5',
  '|gametype|doubles',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|teamsize|p1|2',
  '|teamsize|p2|3',
  '|start',
  '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
  '|switch|p1b: Skarmory|Skarmory, M|100/100',
]
const QUAKE = '|move|p1a: Dugtrio|Earthquake|p2a: Zapdos|[spread] p2a,p2b'

function disguisedTexts(leads: readonly string[], ...lines: string[]): string[] {
  const log = [...INTRO, ...leads, '|turn|1', QUAKE, ...lines].join('\n')
  const stream = buildGen3Stream(buildBattleScript(`${log}\n`))
  const first = INTRO.length + leads.length + 2
  return stream.instructions
    .filter(({ line }) => line >= first)
    .map(({ instruction }) => plain(instruction))
    .filter((step) => typeof step === 'string')
}

describe('a disguised target of a spread move', () => {
  const WORE_OFF = "The opposing Zoroark's illusion wore off!"
  const FAINTED = 'The opposing Zoroark fainted!'
  const endOf = (other: string) => [
    '|-damage|p2a: Zapdos|0 fnt',
    `|-damage|p2b: ${other}|50/100`,
    '|replace|p2a: Zoroark|Zoroark, M',
    '|-end|p2a: Zoroark|Illusion',
    '|faint|p2a: Zoroark',
  ]

  // Scene: the left foe is a Zoroark that stands as Zapdos and faints; the right foe takes a super effective hit.
  it('ends its Illusion and faints before the other target is told', () => {
    const leads = [
      '|switch|p2a: Zapdos|Zapdos|100/100',
      '|switch|p2b: Tyranitar|Tyranitar, M|100/100',
    ]
    const lines = ['|-supereffective|p2b: Tyranitar', ...endOf('Tyranitar')]

    expect(disguisedTexts(leads, ...lines)).toEqual([
      WORE_OFF,
      FAINTED,
      "It's super effective on the opposing Tyranitar!",
    ])
  })

  it('does so beside an ally that has the disguise name', () => {
    const leads = ['|switch|p2a: Zapdos|Zapdos|100/100', '|switch|p2b: Zapdos|Zapdos|100/100']
    const lines = [
      '|-damage|p2a: Zapdos|0 fnt',
      '|-damage|p2b: Zapdos|20/100',
      '|-damage|p1a: Dugtrio|90/100|[from] ability: Rough Skin|[of] p2b: Zapdos',
      '|replace|p2a: Zoroark|Zoroark, M',
      '|-end|p2a: Zoroark|Illusion',
      '|faint|p2a: Zoroark',
    ]

    expect(disguisedTexts(leads, ...lines)).toEqual([
      WORE_OFF,
      FAINTED,
      "Dugtrio was hurt by the opposing Zapdos's Rough Skin!",
    ])
  })
})

// Since Gen 7 Prankster's immunity belongs to the ability's step (`CanTargetBlockPranksterMove`,
// `TARGET_BLOCKED`), so by position it comes before an absorbing ability on its right.
describe('a Dark foe that a Prankster move cannot touch', () => {
  it('tells of it before the absorbing ability of the foe on its right', () => {
    const log = doublesLogOf(
      '|move|p1a: Dugtrio|Cotton Spore|p2a: Tyranitar|[spread] p2a,p2b',
      '|-immune|p2b: Zapdos|[from] ability: Sap Sipper',
      '|-immune|p2a: Tyranitar',
    )
      .replace('|gen|5', '|gen|7')
      // Dugtrio cannot have Prankster.
      .replaceAll('Dugtrio', 'Whimsicott')
    const stream = buildGen3Stream(buildBattleScript(log), { id: 'prankster' })
    const texts = stream.instructions
      .map(({ instruction }) => plain(instruction))
      .filter((step) => typeof step === 'string')
    const at = texts.indexOf(NO_EFFECT_LEFT)

    expect(at).toBeGreaterThan(-1)
    expect(texts.slice(at + 1).join(' ')).toContain('Zapdos')
  })
})
