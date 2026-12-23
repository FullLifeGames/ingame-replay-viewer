import { describe, expect, it } from 'vitest'

import { gen9SceneOf, popUp, printWait } from '../testing'

const TURN = '|turn|2'

// `BattleScript_QuarkDriveActivates` and `BattleScript_ProtosynthesisActivates`: the pop-up, the
// line of the terrain or the sun, the stat's line, each after a medium wait, with the pop-up up
// until the script returns (#197).
describe('Quark Drive and Protosynthesis', () => {
  it.each([
    {
      ability: 'Quark Drive',
      id: 'quarkdriveatk',
      holder: 'p1a: Dugtrio',
      side: 'near',
      lines: [
        "The Electric Terrain activated Dugtrio's Quark Drive!",
        "Dugtrio's Attack was heightened!",
      ],
    },
    {
      ability: 'Quark Drive',
      id: 'quarkdrivespa',
      holder: 'p2a: Tyranitar',
      side: 'far',
      lines: [
        "The Electric Terrain activated the opposing Tyranitar's Quark Drive!",
        "The opposing Tyranitar's Sp. Atk was heightened!",
      ],
    },
    {
      ability: 'Protosynthesis',
      id: 'protosynthesisspe',
      holder: 'p1a: Dugtrio',
      side: 'near',
      lines: [
        "The harsh sunlight activated Dugtrio's Protosynthesis!",
        "Dugtrio's Speed was heightened!",
      ],
    },
  ] as const)('say the lines of $id inside the pop-up', (row) => {
    const scene = gen9SceneOf(
      TURN,
      `|-activate|${row.holder}|ability: ${row.ability}`,
      `|-start|${row.holder}|${row.id}`,
    )
    expect(scene.steps).toEqual([
      popUp(row.side, row.ability, true),
      printWait('med'),
      row.lines[0],
      printWait('med'),
      row.lines[1],
      popUp(row.side, row.ability, false),
    ])
    expect(scene.fallbacks).toEqual([])
  })
})

// `BattleScript_BoosterEnergy`: the item's pop-up and animation with no line, the ability's
// pop-up, "used its Booster Energy to activate", the stat's line (#197, O9).
describe('Booster Energy', () => {
  it('plays the item, then activates the ability as its script does', () => {
    const scene = gen9SceneOf(
      TURN,
      '|-enditem|p1a: Dugtrio|Booster Energy',
      '|-activate|p1a: Dugtrio|ability: Protosynthesis|[fromitem]',
      '|-start|p1a: Dugtrio|protosynthesisspa',
    )
    expect(scene.steps).toEqual([
      expect.objectContaining({ op: 'itemPopUp', side: 'near', flush: true }),
      { op: 'anim', side: 'near', anim: 'heldItemEffect' },
      popUp('near', 'Protosynthesis', true),
      printWait('med'),
      'Dugtrio used its Booster Energy to activate Protosynthesis!',
      printWait('med'),
      "Dugtrio's Sp. Atk was heightened!",
      // `removeitem` comes last (`BattleScript_BoosterEnergy`, #228).
      { op: 'item', side: 'near', slot: 0, item: 0 },
      popUp('near', 'Protosynthesis', false),
    ])
    expect(scene.fallbacks).toEqual([])
  })

  it('leaves the ends of the two abilities as they are (#147)', () => {
    const scene = gen9SceneOf(TURN, '|-end|p1a: Dugtrio|Quark Drive')
    expect(scene.steps).toEqual(["Dugtrio's Quark Drive wore off!"])
  })
})
