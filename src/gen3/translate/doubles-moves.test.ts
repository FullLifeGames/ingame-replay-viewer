// A double's moves in the stream (#160): each plays from its user's position at its target's.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { doublesLogOf } from '../../script/testing'
import { buildGen3Stream } from '../backend'
import { moveOf } from '../tables/lookup'
import { doublesSceneOf, pause, plain, shield } from '../testing'

/** The MOVE of `name` from one position at another, with no turn of its own. */
const moveFrom = (user: string, target: string, name: string, animTurn = 0) => ({
  op: 'move',
  user,
  target,
  move: moveOf(name).number,
  animTurn,
})

const isShowMon = (step: ReturnType<typeof doublesSceneOf>[number]) =>
  typeof step === 'object' && step.op === 'showMon'

describe('Fly on the right', () => {
  const FLY = ['|move|p1b: Skarmory|Fly||[still]', '|-prepare|p1b: Skarmory|Fly']
  const MISS = ['|move|p1b: Skarmory|Fly|p2b: Zapdos|[miss]', '|-miss|p1b: Skarmory|p2b: Zapdos']
  const SHOWN = { op: 'showMon', side: 'nearRight' }

  it('shows the right one again after its hit missed', () => {
    expect(doublesSceneOf(...FLY, ...MISS).at(-1)).toEqual(SHOWN)
  })

  // The game moves the hidden one with its place ("Double: Ally Switch with a hidden ally leaves the
  // ally hidden and its user shown" in rom/gen3/test/replay_double.c).
  it('shows it at the place where Ally Switch put it', () => {
    const swap = [
      '|move|p1a: Dugtrio|Ally Switch|p1a: Dugtrio',
      '|swap|p1a: Dugtrio|1|[from] move: Ally Switch',
    ]
    const miss = MISS.map((line) => line.replace('p1b', 'p1a'))

    expect(doublesSceneOf(...FLY, ...swap, ...miss).filter(isShowMon)).toEqual([
      { op: 'showMon', side: 'near' },
    ])
  })

  it('keeps it hidden while the left one switches', () => {
    const left = '|switch|p1a: Blissey|Blissey, F|100/100'
    const scene = doublesSceneOf(...FLY, left, ...MISS)

    expect(scene.filter(isShowMon)).toEqual([SHOWN])
  })
})

describe('a move in a double', () => {
  it('plays from its user at its target, the ally too', () => {
    const help = '|move|p1b: Skarmory|Helping Hand|p1a: Dugtrio'

    expect(doublesSceneOf(help)).toContainEqual(moveFrom('nearRight', 'near', 'Helping Hand'))
  })

  it('plays at the target left out when the one it names is gone', () => {
    const rock = '|move|p1a: Dugtrio|Stealth Rock|p2a: Tyranitar'

    expect(doublesSceneOf('|faint|p2a: Tyranitar', rock)).toContainEqual(
      moveFrom('near', 'farRight', 'Stealth Rock'),
    )
  })

  // `GetBattleMoveTarget` (src/battle_util.c of the pinned expansion): TARGET_BOTH and
  // TARGET_FOES_AND_ALLY aim at the left foe, or at the right one once the left one fainted.
  it.each([
    ['Rock Slide', 'p2b'],
    ['Earthquake', 'p2b,p1b'],
    ['Earthquake', 'p1b'],
  ])('aims %s at the left foe behind Protect as it hits %s', (name, spread) => {
    const scene = doublesSceneOf(
      `|move|p1a: Dugtrio|${name}|p2b: Zapdos|[spread] ${spread}`,
      '|-activate|p2a: Tyranitar|move: Protect',
    )

    expect(scene).toContainEqual(moveFrom('near', 'far', name))
  })

  // Its script runs for one foe after the other (`MoveEndNextTarget`), so it plays at the first one
  // it works on.
  it('aims a status move at the foe it works on', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Dark Void|p2a: Tyranitar|[spread] p2b',
      '|-activate|p2a: Tyranitar|move: Protect',
      '|-status|p2b: Zapdos|slp',
    )

    expect(scene).toContainEqual(moveFrom('near', 'farRight', 'Dark Void'))
  })

  it('aims a move on its own side at its user', () => {
    const dew = '|move|p1a: Dugtrio|Life Dew|p1a: Dugtrio|[spread] p1a,p1b'

    expect(doublesSceneOf(dew)).toContainEqual(moveFrom('near', 'near', 'Life Dew'))
  })

  // Scene: Earthquake hits Tyranitar and Dugtrio's own ally, and Zapdos is immune.
  it('plays a spread move that one Pokémon is immune to, with a hit on each of the others', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar|[spread] p2a,p1b',
      '|-immune|p2b: Zapdos',
      '|-damage|p2a: Tyranitar|40/100',
      '|-damage|p1b: Skarmory|60/100',
    )

    expect(scene.filter((step) => typeof step === 'object')).toEqual([
      pause('short', 0),
      moveFrom('near', 'far', 'Earthquake'),
      { op: 'together', count: 2 },
      { op: 'hit', side: 'far', effectiveness: 'normal' },
      { op: 'hit', side: 'nearRight', effectiveness: 'normal' },
      { op: 'together', count: 2 },
      { op: 'hp', side: 'far', hp: 40 },
      { op: 'hp', side: 'nearRight', hp: 60 },
      { op: 'flushTextBox' },
    ])
  })

  it('plays a spread move with one Pokémon at its limit, and none with both there', () => {
    const growl = '|move|p1a: Dugtrio|Growl|p2a: Tyranitar|[spread] p2a,p2b'
    const atLimit = (ident: string) => `|-unboost|${ident}|atk|0`
    const falls = '|-unboost|p2b: Zapdos|atk|1'
    const left = atLimit('p2a: Tyranitar')
    const played = moveFrom('near', 'far', 'Growl')

    expect(doublesSceneOf(growl, left, falls)).toContainEqual(played)
    expect(doublesSceneOf(growl, left, atLimit('p2b: Zapdos'))).not.toContainEqual(played)
  })

  // Scene: Zapdos' ability takes in the Discharge of its ally, which still hits the others.
  it('plays a spread move that one Pokémon absorbs', () => {
    const scene = doublesSceneOf(
      '|move|p2a: Tyranitar|Discharge|p2b: Zapdos|[spread] p1a',
      '|-heal|p2b: Zapdos|100/100|[from] ability: Volt Absorb',
      '|-damage|p1a: Dugtrio|50/100',
    )

    expect(scene).toContainEqual(moveFrom('far', 'near', 'Discharge'))
  })

  it('plays no spread move that hits nobody', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] ',
      '|-activate|p2a: Tyranitar|move: Protect',
      '|-activate|p2b: Zapdos|move: Protect',
    )

    expect(scene.filter((step) => typeof step === 'object')).toEqual([
      ...shield('far'),
      ...shield('farRight'),
    ])
  })

  // Scene: Skarmory's Future Sight, used on the right, hits Zapdos after a switch on the left.
  it("plays a future attack's hit from the position it was used at", () => {
    const scene = doublesSceneOf(
      '|move|p1b: Skarmory|Future Sight|p2b: Zapdos',
      '|-start|p1b: Skarmory|move: Future Sight',
      '|switch|p1a: Blissey|Blissey, F|100/100',
      '|-end|p2b: Zapdos|move: Future Sight',
      '|-damage|p2b: Zapdos|50/100',
    )

    expect(scene).toContainEqual(moveFrom('nearRight', 'farRight', 'Future Sight', 1))
  })

  it('plays it from the ally once nobody stands there', () => {
    const scene = doublesSceneOf(
      '|move|p1b: Skarmory|Future Sight|p2b: Zapdos',
      '|-start|p1b: Skarmory|move: Future Sight',
      '|faint|p1b: Skarmory',
      '|-end|p2b: Zapdos|move: Future Sight',
      '|-damage|p2b: Zapdos|50/100',
    )

    expect(scene).toContainEqual(moveFrom('near', 'farRight', 'Future Sight', 1))
  })

  // Scene: Tyranitar's Rock Slide knocks out Dugtrio and Skarmory, and Skarmory's bond takes it.
  it("keeps Destiny Bond's line for the faint of the attacker", () => {
    const scene = doublesSceneOf(
      '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio|[spread] p1a,p1b',
      '|-damage|p1a: Dugtrio|0 fnt',
      '|-damage|p1b: Skarmory|0 fnt',
      '|faint|p1b: Skarmory',
      '|-activate|p1b: Skarmory|move: Destiny Bond',
      '|faint|p1a: Dugtrio',
      '|faint|p2a: Tyranitar',
    )

    expect(scene.slice(-5)).toEqual([
      'Skarmory fainted!',
      'Skarmory took its attacker down with it!',
      { op: 'hp', side: 'far', hp: 0 },
      { op: 'faint', side: 'far' },
      'The opposing Tyranitar fainted!',
    ])
  })
})

describe('Ally Switch', () => {
  const SWITCH = [
    '|move|p1a: Dugtrio|Ally Switch|p1a: Dugtrio',
    '|swap|p1a: Dugtrio|1|[from] move: Ally Switch',
  ]

  it('changes the places of both by its MOVE, so later ops name the new ones', () => {
    const scene = doublesSceneOf(
      ...SWITCH,
      '|-damage|p1b: Dugtrio|50/100|[from] Recoil',
      '|-damage|p1a: Skarmory|70/100|[from] Recoil',
    )

    expect(scene.slice(0, 3)).toEqual([
      'Dugtrio used Ally Switch!',
      moveFrom('near', 'near', 'Ally Switch'),
      'Dugtrio and Skarmory switched places!',
    ])
    expect(scene.filter((step) => typeof step === 'object' && step.op === 'hp')).toEqual([
      { op: 'hp', side: 'nearRight', hp: 50 },
      { op: 'hp', side: 'near', hp: 70 },
    ])
  })

  // Showdown writes `[still]` on a move that fails, and the game plays no animation then; the MOVE
  // would swap the places all the same (#217).
  it('writes no MOVE where it fails, so the places stay', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Ally Switch||[still]',
      '|-fail|p1a: Dugtrio|move: Ally Switch',
      '|-damage|p1a: Dugtrio|50/100|[from] Recoil',
    )

    expect(scene).not.toContainEqual(expect.objectContaining({ op: 'move' }))
    expect(scene).toContainEqual({ op: 'hp', side: 'near', hp: 50 })
  })
})

// gen7vgc2017-2719024956: the Z-Power line starts the next action, so a spread move's lines on the
// Pokémon it hit stay before it (#163).
describe('a Z-Move right after a spread move in a Gen 7 double', () => {
  it('plays the Z-Power and the Z-Move after the lines of the spread move', () => {
    const log = doublesLogOf(
      '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b',
      '|-supereffective|p2b: Zapdos',
      '|-damage|p2a: Tyranitar|80/100',
      '|-damage|p2b: Zapdos|50/100',
      '|-zpower|p2a: Tyranitar',
      '|move|p2a: Tyranitar|Black Hole Eclipse|p1a: Dugtrio|[zeffect]',
    ).replace('|gen|5', '|gen|7')
    const steps = buildGen3Stream(buildBattleScript(log))
      .instructions.filter(({ instruction }) => instruction.op !== 'end')
      .map(({ instruction }) => plain(instruction))
    expect(steps.slice(-7)).toEqual([
      { op: 'flushTextBox' },
      { op: 'printWait', wait: 'none' },
      'The opposing Tyranitar surrounded itself with its Z-Power!',
      { op: 'zPower', side: 'far' },
      'The opposing Tyranitar unleashes its full-force Z-Move!',
      'The opposing Tyranitar used Black Hole Eclipse!',
      moveFrom('far', 'near', 'Black Hole Eclipse'),
    ])
  })
})
