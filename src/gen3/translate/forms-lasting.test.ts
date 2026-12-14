// Lasting form changes (#171): each plays the script the pinned expansion runs for it, and
// FORM_CHANGE marks the form lasting, so the ROM keeps it with the party slot. The ability's
// activation before the change says nothing of its own: the change's scene says it.
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { moveOf, speciesOf } from '../tables/lookup'
import { gen7SceneOf, gen8SceneOf, gen9SceneOf, pause, popUp, printWait } from '../testing'
import type { Instruction } from '../stream/instructions'

type Look = Extract<Instruction, { op: 'formChange' }>['look']

const lasting = (name: string, look: Look) => ({
  op: 'formChange',
  side: 'near',
  species: speciesOf(name).number,
  look,
  lasting: true,
})

/** The steps of `scene` from log line `from` on. */
function stepsFrom(scene: ReturnType<typeof gen7SceneOf>, from: number) {
  return scene.steps.filter((_, at) => (scene.lines[at] ?? 0) >= from)
}

const crunchAt = (target: string) => [
  'The opposing Tyranitar used Crunch!',
  { op: 'move', user: 'far', target: 'near', move: moveOf('Crunch').number, animTurn: 0 },
  { op: 'hit', side: target, effectiveness: 'normal' },
  { op: 'hp', side: target, hp: 100 },
]

describe('a lasting form change', () => {
  // `BattleScript_BattleBondActivatesOnMoveEndAttacker`: `pause 5`, the pop-up,
  // STRINGID_ATTACKERBECAMEFULLYCHARGED with no wait, the change, STRINGID_ATTACKERBECAMEASHSPECIES.
  it('plays Battle Bond: the pause, the pop-up, both lines around the change', () => {
    const scene = gen7SceneOf(
      '|switch|p1a: Greninja|Greninja, M|100/100',
      '|move|p1a: Greninja|Hydro Pump|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|0 fnt',
      '|faint|p2a: Tyranitar',
      '|-activate|p1a: Greninja|ability: Battle Bond',
      '|detailschange|p1a: Greninja|Greninja-Ash, M',
    )

    expect(stepsFrom(scene, NEXT + 4)).toEqual([
      pause('five', 2),
      popUp('near', 'Battle Bond', true),
      printWait('none'),
      'Greninja became fully charged due to its bond with its trainer!',
      lasting('Greninja-Ash', 'change'),
      'Greninja became Ash-Greninja!',
      popUp('near', 'Battle Bond', false),
    ])
    expect(scene.fallbacks).toEqual([])
  })

  // `BattleScript_BattlerFormChangeDisguise`: the pop-up, `pause B_WAIT_TIME_LONG`, the change with
  // B_ANIM_FORM_CHANGE_DISGUISE, STRINGID_PKMNDISGUISEWASBUSTED and `waitmessage B_WAIT_TIME_SHORT`.
  // The move hits the disguise for 0 HP, so its animation plays.
  const disguise = [
    '|switch|p1a: Mimikyu|Mimikyu, M|100/100',
    '|move|p2a: Tyranitar|Crunch|p1a: Mimikyu',
    '|-activate|p1a: Mimikyu|ability: Disguise',
    '|-damage|p1a: Mimikyu|100/100',
    '|detailschange|p1a: Mimikyu|Mimikyu-Busted, M',
  ]
  const busted = [
    popUp('near', 'Disguise', true),
    pause('long', 0),
    lasting('Mimikyu-Busted', 'disguise'),
    printWait('short'),
    "Mimikyu's disguise was busted!",
    popUp('near', 'Disguise', false),
  ]

  it('plays Disguise after the hit: the pop-up, the long pause, the change, the busted line', () => {
    const scene = gen7SceneOf(...disguise)

    expect(scene.steps).toEqual([...crunchAt('near'), ...busted])
    expect(scene.fallbacks).toEqual([])
  })

  // `BattleScript_ApplyDisguiseFormChangeHPLoss` from Gen 8 on: the bar moves with no line.
  it('moves the bar after the busted line in Gen 8, with no line', () => {
    const scene = gen8SceneOf(
      ...disguise,
      '|-damage|p1a: Mimikyu|88/100|[from] pokemon: Mimikyu-Busted',
    )

    expect(scene.steps).toEqual([
      ...crunchAt('near'),
      ...busted,
      { op: 'hp', side: 'near', hp: 88 },
    ])
    expect(scene.fallbacks).toEqual([])
  })

  // `BattleScript_IceFaceNullsDamage` calls `BattleScript_TargetFormChangeWithString`: `pause 5`,
  // the target's pop-up, flushtextbox, the change, then STRINGID_PKMNTRANSFORMED.
  it('plays Ice Face after the hit: the pause, the pop-up, the change, the line', () => {
    const scene = gen8SceneOf(
      '|switch|p1a: Eiscue|Eiscue, M|100/100',
      '|move|p2a: Tyranitar|Crunch|p1a: Eiscue',
      '|-activate|p1a: Eiscue|ability: Ice Face',
      '|-damage|p1a: Eiscue|100/100',
      '|detailschange|p1a: Eiscue|Eiscue-Noice, M',
    )

    expect(scene.steps).toEqual([
      ...crunchAt('near'),
      pause('five', 2),
      popUp('near', 'Ice Face', true),
      { op: 'flushTextBox' },
      lasting('Eiscue-Noice', 'change'),
      'Eiscue transformed!',
      popUp('near', 'Ice Face', false),
    ])
    expect(scene.fallbacks).toEqual([])
  })

  // The game turns Palafin into its Hero form at the switch-out with no script
  // (FORM_CHANGE_BATTLE_SWITCH); `BattleScript_ZeroToHeroActivates` says it at the next switch-in.
  it("plays Palafin's change with no look before its switch-out, and Zero to Hero after", () => {
    const scene = gen9SceneOf(
      '|switch|p1a: Palafin|Palafin, M|100/100',
      '|turn|1',
      '|detailschange|p1a: Palafin|Palafin-Hero, M',
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
      '|turn|2',
      '|switch|p1a: Palafin|Palafin-Hero, M|100/100',
      '|-activate|p1a: Palafin|ability: Zero to Hero',
    )

    expect(stepsFrom(scene, NEXT + 2)).toEqual([
      lasting('Palafin-Hero', 'none'),
      'Palafin, come back!',
      { op: 'withdraw', side: 'near' },
      'Go! Dugtrio!',
      { op: 'switchIn', side: 'near', slot: 0, hp: 100, status: 'none' },
      { op: 'turn', number: 2 },
      'Dugtrio, come back!',
      { op: 'withdraw', side: 'near' },
      'Go! Palafin!',
      { op: 'switchIn', side: 'near', slot: 1, hp: 100, status: 'none' },
      pause('short', 3),
      popUp('near', 'Zero to Hero', true),
      'Palafin underwent a heroic transformation!',
      popUp('near', 'Zero to Hero', false),
    ])
    expect(scene.fallbacks).toEqual([])
  })

  // `BattleScript_BattlerFormChangeWithString` turns Eiscue back in snow: its pop-up leads by one
  // command more than the break's.
  it('plays Ice Face coming back in snow by the other script', () => {
    const scene = gen9SceneOf(
      '|switch|p1a: Eiscue|Eiscue-Noice, M|100/100',
      '|-activate|p1a: Eiscue|ability: Ice Face',
      '|detailschange|p1a: Eiscue|Eiscue, M',
    )

    expect(stepsFrom(scene, NEXT + 1)).toEqual([
      pause('five', 3),
      popUp('near', 'Ice Face', true),
      { op: 'flushTextBox' },
      lasting('Eiscue', 'change'),
      'Eiscue transformed!',
      popUp('near', 'Ice Face', false),
    ])
    expect(scene.fallbacks).toEqual([])
  })

  it('plays a change by another ability as Ice Face does, and names the form fallback', () => {
    const scene = gen7SceneOf(
      '|switch|p1a: Cramorant|Cramorant|100/100',
      '|-activate|p1a: Cramorant|ability: Gulp Missile',
      '|detailschange|p1a: Cramorant|Cramorant-Gulping',
    )

    expect(stepsFrom(scene, NEXT + 1)).toEqual([
      popUp('near', 'Gulp Missile', true),
      { op: 'flushTextBox' },
      lasting('Cramorant-Gulping', 'change'),
      'Cramorant transformed!',
      popUp('near', 'Gulp Missile', false),
    ])
    expect(scene.fallbacks.map(({ kind, detail }) => ({ kind, detail }))).toEqual([
      {
        kind: 'form',
        detail:
          'Cramorant-Gulping through Gulp Missile: the game\'s own scene for it does not play, and the change shows with "transformed!"',
      },
    ])
  })

  // Gen 9's Battle Bond raises stats and changes no form.
  it('keeps the line of an activation that no lasting change follows', () => {
    const scene = gen9SceneOf(
      '|switch|p1a: Greninja|Greninja-Bond, M|100/100',
      '|-activate|p1a: Greninja|ability: Battle Bond',
      '|-boost|p1a: Greninja|atk|1|[from] ability: Battle Bond',
      '|turn|2',
      '|detailschange|p1a: Greninja|Greninja-Ash, M',
    )

    expect(stepsFrom(scene, NEXT + 1).slice(0, 1)).toEqual(['Greninja used Battle Bond!'])
  })
})
