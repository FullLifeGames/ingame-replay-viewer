// The lasting changes that play a script of their own (#203): Primal Reversion, Ultra Burst, the
// Tera formes, Tera Shift and Power Construct. Each is the pinned expansion's script, written as
// FORM_CHANGE with the look the ROM draws it with.
import { describe, expect, it } from 'vitest'

import { itemOf, speciesOf } from '../tables/lookup'
import { gen7SceneOf, gen8SceneOf, gen9SceneOf, pause, popUp, printWait } from '../testing'
import type { Instruction } from '../stream/instructions'

type Look = Extract<Instruction, { op: 'formChange' }>['look']
type Place = 'near' | 'far'

const lasting = (name: string, look: Look, side: Place = 'near') => ({
  op: 'formChange',
  side,
  species: speciesOf(name).number,
  look,
  lasting: true,
})

const FLUSH = { op: 'flushTextBox' }
const orb = (name: string, side: Place) => ({
  op: 'item',
  side,
  slot: expect.any(Number) as number,
  item: itemOf(name).number,
})

describe('a Primal Reversion', () => {
  // `BattleScript_PrimalReversion`: flushtextbox, the change, B_ANIM_PRIMAL_REVERSION, the change
  // again, STRINGID_PKMNREVERTEDTOPRIMAL with `waitmessage B_WAIT_TIME_LONG`. The animation picks
  // its picture from the orb the Pokémon holds, so the stream holds it first.
  it.each([
    { base: 'Groudon', held: 'Red Orb', side: 'near', slot: 'p1a', owner: "Groudon's" },
    { base: 'Kyogre', held: 'Blue Orb', side: 'far', slot: 'p2a', owner: "The opposing Kyogre's" },
  ] as const)(
    'plays $base: the flush, the orb, the primal change, the line',
    ({ base, held, side, slot, owner }) => {
      const scene = gen7SceneOf(
        `|switch|${slot}: ${base}|${base}, L50|100/100`,
        `|detailschange|${slot}: ${base}|${base}-Primal, L50`,
        `|-primal|${slot}: ${base}`,
      )

      expect(scene.steps.slice(-4)).toEqual([
        FLUSH,
        orb(held, side),
        lasting(`${base}-Primal`, 'primal', side),
        `${owner} Primal Reversion! It reverted to its primal state!`,
      ])
      expect(scene.fallbacks).toEqual([])
    },
  )
})

describe('an Ultra Burst', () => {
  // `BattleScript_UltraBurst`: flushtextbox, STRINGID_ULTRABURSTREACTING and its long wait, the
  // change, B_ANIM_ULTRA_BURST, STRINGID_ULTRABURSTCOMPLETED.
  it('plays the light line, the change, the completed line', () => {
    const scene = gen7SceneOf(
      '|switch|p1a: Necrozma|Necrozma-Dusk-Mane, L50|100/100',
      '|detailschange|p1a: Necrozma|Necrozma-Ultra, L50',
      '|-burst|p1a: Necrozma|Necrozma-Dusk-Mane|Ultranecrozium Z',
    )

    expect(scene.steps.slice(-4)).toEqual([
      FLUSH,
      'Bright light is about to burst out of Necrozma!',
      lasting('Necrozma-Ultra', 'ultraBurst'),
      'Necrozma regained its true power through Ultra Burst!',
    ])
    expect(scene.fallbacks).toEqual([])
  })
})

describe('a Tera forme', () => {
  // `BattleScript_TeraFormChange`: flushtextbox, "storing energy", the change with no animation,
  // the charge, `applyterastallization`, the activation, the Tera line.
  it.each([
    ['Ogerpon-Wellspring-Tera, F, tera:Water', 'Ogerpon', 'Water'],
    ['Ogerpon-Teal-Tera, F, tera:Grass', 'Ogerpon', 'Grass'],
    ['Terapagos-Stellar, M, tera:Stellar', 'Terapagos', 'Stellar'],
  ])(
    'puts the change between "storing energy" and the Tera animation (%s)',
    (details, base, type) => {
      const scene = gen9SceneOf(
        `|switch|p1a: ${base}|${base}, F|100/100`,
        `|-terastallize|p1a: ${base}|${type}`,
        `|detailschange|p1a: ${base}|${details}`,
      )
      const forme = details.split(',')[0] ?? ''

      expect(scene.steps.slice(-6)).toEqual([
        FLUSH,
        printWait('none'),
        `${base} is storing energy!`,
        lasting(forme, 'none'),
        expect.objectContaining({ op: 'tera', side: 'near' }),
        `${base} terastallized into the ${type} type!`,
      ])
      expect(scene.fallbacks).toEqual([])
    },
  )
})

describe('a Tera forme apart from its Terastallization', () => {
  // A line between the two keeps the change out of the script's place: it plays alone, with no
  // animation and no line, as the game's own change does at a switch-out.
  it('plays the change with the look none and no line', () => {
    const scene = gen9SceneOf(
      '|switch|p1a: Ogerpon|Ogerpon, F|100/100',
      '|-terastallize|p1a: Ogerpon|Water',
      '|-ability|p1a: Ogerpon|Embody Aspect (Wellspring)|boost',
      '|detailschange|p1a: Ogerpon|Ogerpon-Wellspring-Tera, F, tera:Water',
    )

    expect(scene.steps.at(-1)).toEqual(lasting('Ogerpon-Wellspring-Tera', 'none'))
    expect(scene.steps.filter((step) => step === 'Ogerpon transformed!')).toEqual([])
  })
})

describe('Tera Shift', () => {
  // `BattleScript_BattlerFormChangeWithString`: `pause 5`, the pop-up, flushtextbox, the change,
  // STRINGID_PKMNTRANSFORMED. Showdown's heal after the change is silent, and moves the bar.
  it("plays Terapagos's change inside its pop-up and heals no bar", () => {
    const scene = gen9SceneOf(
      '|switch|p1a: Terapagos|Terapagos, M|100/100',
      '|-activate|p1a: Terapagos|ability: Tera Shift',
      '|detailschange|p1a: Terapagos|Terapagos-Terastal, M',
      '|-heal|p1a: Terapagos|100/100|[silent]',
    )

    expect(scene.steps.slice(-7)).toEqual([
      pause('five', 3),
      popUp('near', 'Tera Shift', true),
      FLUSH,
      lasting('Terapagos-Terastal', 'change'),
      'Terapagos transformed!',
      popUp('near', 'Tera Shift', false),
      { op: 'hp', side: 'near', hp: 100 },
    ])
    expect(scene.fallbacks).toEqual([])
  })
})

describe('Power Construct', () => {
  // `BattleScript_PowerConstruct`: flushtextbox, STRINGID_POWERCONSTRUCTPRESENCEOFMANY and a short
  // wait, the pop-up, the change, STRINGID_POWERCONSTRUCTTRANSFORM and a short wait.
  it('says the presence line, opens the pop-up, changes the form, says it is Complete', () => {
    const scene = gen8SceneOf(
      '|switch|p1a: Zygarde|Zygarde, L70|146/298',
      '|-activate|p1a: Zygarde|ability: Power Construct',
      '|detailschange|p1a: Zygarde|Zygarde-Complete, L70',
      '|-heal|p1a: Zygarde|266/418|[silent]',
    )

    expect(scene.steps.slice(-10)).toEqual([
      FLUSH,
      printWait('short'),
      'You sense the presence of many!',
      popUp('near', 'Power Construct', true),
      { op: 'maxHp', side: 'near', slot: 1, maxHp: 418, hp: 266 },
      lasting('Zygarde-Complete', 'powerConstruct'),
      printWait('short'),
      'Zygarde transformed into its Complete Forme!',
      popUp('near', 'Power Construct', false),
      { op: 'hp', side: 'near', hp: 266 },
    ])
    expect(scene.fallbacks).toEqual([])
  })
})
