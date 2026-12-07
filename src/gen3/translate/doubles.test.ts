// A double in the stream (#160): every op names the position its Pokémon stands at.
import { describe, expect, it } from 'vitest'

import { noStateDetail, sharedSlotDetail } from '../../script/details'
import { doublesScriptOf, scriptOf } from '../../script/testing'
import { itemOf, speciesOf } from '../tables/lookup'
import { doublesSceneOf, plain, popUp, textOf, translatedDouble } from '../testing'
import { translate } from './index'

const FULL_HP = { hp: 100, status: 'none' }

describe('the battle type of the stream', () => {
  it("is a single's or a double's, as the battle script's", () => {
    expect(translate(scriptOf()).battleType).toBe('single')
    expect(translate(doublesScriptOf()).battleType).toBe('double')
  })
})

describe('the leads of a double', () => {
  it('come out two at a time, each side with one line and its right one first', () => {
    const scene = translatedDouble().instructions.map(({ instruction }) => plain(instruction))

    expect(scene).toEqual([
      { op: 'intro' },
      'You are challenged by Bob!',
      'Bob sent out Tyranitar and Zapdos!',
      { op: 'sendOut', side: 'farRight', slot: 1, ...FULL_HP },
      { op: 'sendOut', side: 'far', slot: 0, ...FULL_HP },
      'Go! Dugtrio and Skarmory!',
      { op: 'sendOut', side: 'nearRight', slot: 1, ...FULL_HP },
      { op: 'sendOut', side: 'near', slot: 0, ...FULL_HP },
      { op: 'end', outcome: 'unknown' },
    ])
  })

  it.each([
    ['near', 'left'],
    ['far', 'right'],
  ])('are refused when the %s side has only its %s one', (side, position) => {
    const script = doublesScriptOf()
    const events = script.events.filter(
      (event) =>
        event.kind !== 'switchIn' || event.who.side !== side || event.who.position === position,
    )

    expect(() => translate({ ...script, events })).toThrow(
      `a double starts with two Pokémon a side, the ${side} side with one`,
    )
  })
})

describe('a switch in a double', () => {
  it('replaces the right one and leaves the left one out', () => {
    expect(doublesSceneOf('|switch|p1b: Blissey|Blissey, F|100/100')).toEqual([
      'Skarmory, come back!',
      { op: 'withdraw', side: 'nearRight' },
      'Go! Blissey!',
      { op: 'switchIn', side: 'nearRight', slot: 2, ...FULL_HP },
    ])
  })

  it('brings the right one in after a faint there', () => {
    const lines = ['|faint|p2b: Zapdos', '|switch|p2b: Blissey|Blissey, F|100/100']

    expect(doublesSceneOf(...lines)).toEqual([
      { op: 'faint', side: 'farRight' },
      'The opposing Zapdos fainted!',
      'Bob sent out Blissey!',
      { op: 'switchIn', side: 'farRight', slot: 2, ...FULL_HP },
    ])
  })

  it("ends a disguise on the right at the right one's position", () => {
    expect(doublesSceneOf('|replace|p2b: Zoroark|Zoroark, M')).toEqual([
      { op: 'illusionOff', side: 'farRight', slot: 2 },
    ])
  })

  // Scene: Bob's Zoroark came in on the left as the Zapdos on the right, so both positions hold
  // Zapdos's team slot until the disguise ends (#146).
  it("moves a disguise of the Pokémon beside it to its own slot, and leaves the copy's alone", () => {
    const scene = doublesSceneOf(
      '|switch|p2a: Zapdos|Zapdos|100/100',
      '|-damage|p2a: Zapdos|50/100|[from] Recoil',
      '|replace|p2a: Zoroark|Zoroark, M',
      '|-end|p2a: Zoroark|Illusion',
      '|-damage|p2b: Zapdos|70/100|[from] Recoil',
    )

    const ops = scene.filter((step) => typeof step !== 'string')
    expect(ops.slice(-3)).toEqual([
      { op: 'hp', side: 'far', hp: 50 },
      { op: 'illusionOff', side: 'far', slot: 2 },
      { op: 'hp', side: 'farRight', hp: 70 },
    ])
    expect(textOf(scene)).toContain("The opposing Zoroark's illusion wore off!")
  })

  // Scene: Bob's Zoroark comes in on the left as the Zapdos that stands on the right (D7).
  it('lists a disguise beside the Pokémon it copies, and keeps each at its position', () => {
    const { instructions, fallbacks } = translatedDouble(
      '|switch|p2a: Zapdos|Zapdos|100/100',
      '|-damage|p2a: Zapdos|50/100|[from] Recoil',
      '|-damage|p2b: Zapdos|70/100|[from] Recoil',
    )
    const bars = instructions.flatMap(({ instruction }) =>
      instruction.op === 'hp' ? [[instruction.side, instruction.hp]] : [],
    )

    expect(bars).toEqual([
      ['far', 50],
      ['farRight', 70],
    ])
    expect(fallbacks.map(({ kind, detail }) => [kind, detail])).toEqual([
      ['mechanic', sharedSlotDetail('Zapdos')],
    ])
  })
})

describe("a status and an item name their Pokémon's position", () => {
  it('for a cure of the right one', () => {
    const lines = ['|-status|p1b: Skarmory|par', '|-curestatus|p1b: Skarmory|par|[msg]']

    expect(doublesSceneOf(...lines).at(-1)).toEqual({
      op: 'status',
      side: 'nearRight',
      slot: 1,
      status: 'none',
    })
  })

  // Scene: Aromatherapy cures Dugtrio on the left, Skarmory on the bench and Blissey in its place.
  it('for a cure of the whole team, with the left position for the bench (D6)', () => {
    const scene = doublesSceneOf(
      '|-status|p1a: Dugtrio|par',
      '|-status|p1b: Skarmory|par',
      '|switch|p1b: Blissey|Blissey, F|100/100',
      '|-status|p1b: Blissey|brn',
      '|-cureteam|p1b: Blissey|[from] move: Aromatherapy',
    )

    expect(scene.slice(-3)).toEqual([
      { op: 'status', side: 'near', slot: 0, status: 'none' },
      { op: 'status', side: 'near', slot: 1, status: 'none' },
      { op: 'status', side: 'nearRight', slot: 2, status: 'none' },
    ])
  })

  it('for an item the right one gets and loses', () => {
    const item = itemOf('Choice Band').number
    const scene = doublesSceneOf(
      '|-item|p2b: Zapdos|Choice Band|[from] move: Trick',
      '|-enditem|p2b: Zapdos|Choice Band|[from] move: Knock Off|[of] p1a: Dugtrio',
    )

    expect(scene.filter((step) => typeof step === 'object')).toEqual([
      { op: 'item', side: 'farRight', slot: 1, item },
      { op: 'item', side: 'farRight', slot: 1, item: 0 },
    ])
  })

  // Scene: Gen 4 logs no [of], and Dugtrio knocks off the item of its own ally.
  it('and the last mover as the taker of an item, an ally too', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Knock Off|p1b: Skarmory',
      '|-enditem|p1b: Skarmory|Choice Band|[from] move: Knock Off',
    )

    expect(scene).toContain("Dugtrio knocked off Skarmory's Choice Band!")
  })
})

describe('what shows over a Pokémon in a double', () => {
  it('is the pop-up at the right position', () => {
    expect(doublesSceneOf('|-ability|p2b: Zapdos|Pressure')).toContainEqual(
      popUp('farRight', 'Pressure', true),
    )
  })

  it('is the weather over the one Pokémon left out', () => {
    const faints = ['|faint|p1a: Dugtrio', '|faint|p2a: Tyranitar', '|faint|p2b: Zapdos']
    const rain = ['|-weather|RainDance', '|-weather|RainDance|[upkeep]']
    const scene = doublesSceneOf(...rain.slice(0, 1), ...faints, ...rain.slice(1))

    expect(scene.at(-1)).toEqual({ op: 'anim', side: 'nearRight', anim: 'rainContinues' })
  })
})

// Scene: the test replays of #168, where a Pokémon at the right Terastallizes or Mega Evolves.
describe('a gimmick in a double', () => {
  it('Terastallizes the Pokémon at the near right position', () => {
    expect(doublesSceneOf('|-terastallize|p1b: Skarmory|Fairy')).toContainEqual({
      op: 'tera',
      side: 'nearRight',
      teraType: 19,
    })
  })

  it('Mega Evolves the Pokémon at the far right position', () => {
    const scene = doublesSceneOf(
      '|switch|p2b: Venusaur|Venusaur, M|100/100',
      '|detailschange|p2b: Venusaur|Venusaur-Mega, M',
      '|-mega|p2b: Venusaur|Venusaur|Venusaurite',
    )

    expect(scene).toContainEqual({
      op: 'megaEvolve',
      side: 'farRight',
      species: speciesOf('Venusaur-Mega').number,
    })
  })
})

describe('the Pledge moves of two allies', () => {
  it.each([
    ['|-waiting|p1a: Dugtrio|p1b: Skarmory', 'pledgeWaits'],
    ['|-combine', 'pledgeCombines'],
  ] as const)('are listed as not shown: %j', (line, phase) => {
    const { fallbacks } = translatedDouble(line)

    expect(fallbacks.map(({ kind, detail }) => [kind, detail])).toEqual([
      ['mechanic', noStateDetail('a Pledge move', phase)],
    ])
  })
})
