// The lines of those a spread move hits (#160): each one's items and its faint with its own.
import { describe, expect, it } from 'vitest'

import { itemOf } from '../tables/lookup'
import { doublesSceneOf, textOf } from '../testing'

const ROCK_SLIDE = '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b'
const EARTHQUAKE = '|move|p1a: Dugtrio|Earthquake|p2b: Zapdos|[spread] p2a,p1b'

describe('the items of those a spread move hits', () => {
  const SASH = '|-enditem|p2a: Tyranitar|Focus Sash'
  const BERRY = [
    '|-enditem|p2b: Zapdos|Charti Berry|[eat]',
    '|-enditem|p2b: Zapdos|Charti Berry|[weaken]',
  ]
  const DAMAGE = ['|-damage|p2a: Tyranitar|1/100', '|-damage|p2b: Zapdos|40/100']

  // Scene: Tyranitar hangs on by its Focus Sash, and Zapdos' berry weakens its hit.
  it('are eaten before the MOVE, and each is said with its holder', () => {
    const scene = doublesSceneOf(ROCK_SLIDE, SASH, ...BERRY, ...DAMAGE)
    const berry = itemOf('Charti Berry').number

    expect(scene.slice(1, 5)).toEqual([
      { op: 'itemPopUp', side: 'farRight', item: berry, flush: true },
      { op: 'anim', side: 'farRight', anim: 'heldItemBerry' },
      { op: 'item', side: 'farRight', slot: 1, item: 0 },
      expect.objectContaining({ op: 'move' }),
    ])
    expect(textOf(scene).slice(1)).toEqual([
      'The opposing Tyranitar hung on using its Focus Sash!',
      "The opposing Zapdos's Charti Berry lessened the damage it took!",
    ])
  })

  it('that heal come with their holder, before the next one', () => {
    const scene = doublesSceneOf(
      ROCK_SLIDE,
      '|-crit|p2b: Zapdos',
      ...DAMAGE,
      '|-enditem|p2a: Tyranitar|Sitrus Berry|[eat]',
      '|-heal|p2a: Tyranitar|26/100|[from] item: Sitrus Berry',
    )

    expect(scene.slice(-3)).toEqual([
      { op: 'hp', side: 'far', hp: 26 },
      { op: 'flushTextBox' },
      'A critical hit on the opposing Zapdos!',
    ])
  })

  it('that switch their holder out wait for the lines of all', () => {
    const scene = doublesSceneOf(
      ROCK_SLIDE,
      '|-crit|p2b: Zapdos',
      ...DAMAGE,
      '|-enditem|p2a: Tyranitar|Eject Button',
      '|switch|p2a: Blissey|Blissey, F|100/100',
    )

    expect(textOf(scene).slice(1)).toEqual([
      'A critical hit on the opposing Zapdos!',
      'The opposing Tyranitar is switched out with the Eject Button!',
      'Bob sent out Blissey!',
    ])
  })
})

describe('those a spread move knocks out', () => {
  const KNOCK_OUTS = ['|-damage|p2a: Tyranitar|0 fnt', '|-damage|p1b: Skarmory|0 fnt']
  const FAINTS = ['|faint|p2a: Tyranitar', '|faint|p1b: Skarmory']

  it('faint each after its own lines (D8)', () => {
    const scene = doublesSceneOf(
      EARTHQUAKE,
      '|-crit|p2a: Tyranitar',
      '|-crit|p1b: Skarmory',
      ...KNOCK_OUTS,
      ...FAINTS,
    )

    expect(textOf(scene).slice(1)).toEqual([
      'A critical hit on the opposing Tyranitar!',
      'The opposing Tyranitar fainted!',
      'A critical hit on Skarmory!',
      'Skarmory fainted!',
    ])
  })

  // Record, green from the start (#203): the last turn of a Reg I replay. The first target takes a
  // neutral knock-out and so has no effectiveness line; the second one's comes after the first one's
  // faint, as the game says it (`rom/gen3/test/replay_spread.c`).
  it("say the second target's effectiveness after the first one's faint", () => {
    const scene = doublesSceneOf(
      ROCK_SLIDE,
      '|-supereffective|p2b: Zapdos',
      '|-damage|p2a: Tyranitar|0 fnt',
      '|-damage|p2b: Zapdos|0 fnt',
      '|faint|p2a: Tyranitar',
      '|faint|p2b: Zapdos',
    )

    expect(textOf(scene).slice(1)).toEqual([
      'The opposing Tyranitar fainted!',
      "It's super effective on the opposing Zapdos!",
      'The opposing Zapdos fainted!',
    ])
  })

  it("faint before the user's own lines that the log has first", () => {
    const boost = '|-boost|p1a: Dugtrio|atk|1'

    expect(textOf(doublesSceneOf(EARTHQUAKE, ...KNOCK_OUTS, boost, ...FAINTS)).slice(1)).toEqual([
      'The opposing Tyranitar fainted!',
      'Skarmory fainted!',
      "Dugtrio's Attack rose!",
    ])
  })

  it('faint where the log has it once another line names them', () => {
    const recoil = '|-damage|p1a: Dugtrio|80/100|[from] ability: Aftermath|[of] p2a: Tyranitar'
    const scene = doublesSceneOf(
      EARTHQUAKE,
      ...KNOCK_OUTS,
      '|-boost|p1a: Dugtrio|atk|1',
      recoil,
      ...FAINTS,
    )

    expect(textOf(scene).slice(-2)).toEqual([
      "Dugtrio was hurt by the opposing Tyranitar's Aftermath!",
      'The opposing Tyranitar fainted!',
    ])
  })

  it('keep the hurt their ability does to the user with their own lines', () => {
    const scene = doublesSceneOf(
      EARTHQUAKE,
      '|-crit|p1b: Skarmory',
      '|-damage|p2a: Tyranitar|50/100',
      '|-damage|p1b: Skarmory|50/100',
      '|-damage|p1a: Dugtrio|80/100|[from] ability: Rough Skin|[of] p2a: Tyranitar',
    )

    expect(textOf(scene).at(-1)).toBe('A critical hit on Skarmory!')
  })
})

// Champions' tiers (#168): `ShouldPrintTwoFoesMessage` (src/battle_script_commands.c) joins two
// foes only when both hits have the same result, and a tier 2 result is not a tier 1 one.
describe("the effectiveness tiers of Champions' spread moves", () => {
  const both = (user: string, kind: string, tiers: readonly [string, string]) =>
    textOf(
      doublesSceneOf(
        `|move|${user}|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b`,
        `|-${kind}|p2a: Tyranitar|${tiers[0]}`,
        `|-${kind}|p2b: Zapdos|${tiers[1]}`,
        '|-damage|p2a: Tyranitar|50/100',
        '|-damage|p2b: Zapdos|40/100',
      ),
    ).slice(1)

  it('say each foe on its own line when their tiers differ', () => {
    expect(both('p1a: Dugtrio', 'supereffective', ['2', '1'])).toEqual([
      "It's extremely effective on the opposing Tyranitar!",
      "It's super effective on the opposing Zapdos!",
    ])
    expect(both('p1a: Dugtrio', 'resisted', ['1', '2'])).toEqual([
      "It's not very effective on the opposing Tyranitar.",
      "It's mostly ineffective on the opposing Zapdos.",
    ])
  })

  it('say two foes of tier 2 alike in one line', () => {
    expect(both('p1a: Dugtrio', 'supereffective', ['2', '2'])).toEqual([
      "It's extremely effective on the opposing Tyranitar and Zapdos!",
    ])
    expect(both('p1b: Skarmory', 'resisted', ['2', '2'])).toEqual([
      "It's mostly ineffective on the opposing Zapdos and Tyranitar.",
    ])
  })
})
