// The Z effects other than the raises and the G-Max side effects as the pinned expansion plays
// them (#171). `SetZEffect` (src/battle_z_move.c) plays a status Z-Move's effect after the Z-Power
// and before the attack string, with its line from `gZEffectStringIds`; a G-Max Move's side effect
// says its line from `gDamageNonTypesStartStringIds` or `gDmgHazardsStringIds`.
import { describe, expect, it } from 'vitest'

import { moveOf } from '../tables/lookup'
import { gen7SceneOf, gen8SceneOf, printWait } from '../testing'

const zPowerOf = (name: string) => [
  { op: 'flushTextBox' },
  printWait('none'),
  `The opposing ${name} surrounded itself with its Z-Power!`,
  { op: 'zPower', side: 'far' },
]

const moveOp = (name: string): unknown =>
  expect.objectContaining({ op: 'move', user: 'far', move: moveOf(name).number })

/** Tyranitar's status Z-Move `move` after `before`, then the lines `after` logs. */
const zMoveScene = (before: string, move: string, ...after: string[]) =>
  gen7SceneOf(
    before,
    '|-zpower|p2a: Tyranitar',
    `|move|p2a: Tyranitar|Z-${move}|p2a: Tyranitar|[anim]${move}`,
    ...after,
  )

describe('the Z effects other than the raises (#171)', () => {
  // Z_EFFECT_RECOVER_HP: `BattleScript_RecoverHPZMove` moves the bar, then says its line.
  it("says a Z-Move's heal in the game's Z line, before the move", () => {
    const scene = gen7SceneOf(
      '|switch|p2a: Gengar|Gengar|50/100',
      '|-zpower|p2a: Gengar',
      '|move|p2a: Gengar|Z-Haze|p2a: Gengar|[anim]Haze',
      '|-heal|p2a: Gengar|100/100|[zeffect]',
      '|-clearallboost',
    )
    expect(scene.steps.slice(0, 7)).toEqual([
      ...zPowerOf('Gengar'),
      expect.objectContaining({ op: 'hp', side: 'far' }),
      'The opposing Gengar restored its HP using its Z-Power!',
      'The opposing Gengar used Haze!',
    ])
    expect(scene.fallbacks).toEqual([])
  })

  // Z_EFFECT_BOOST_CRITS through `BattleScript_ZEffectPrintString`.
  it('says Z-Focus Energy boosts the critical-hit ratio, before the move', () => {
    const scene = zMoveScene(
      '|turn|2',
      'Tailwind',
      '|-start|p2a: Tyranitar|move: Focus Energy|[zeffect]',
      '|-sidestart|p2: Bob|move: Tailwind',
    )
    expect(scene.steps.slice(0, 7)).toEqual([
      ...zPowerOf('Tyranitar'),
      'The opposing Tyranitar boosted its critical-hit ratio using its Z-Power!',
      'The opposing Tyranitar used Tailwind!',
      moveOp('Tailwind'),
    ])
    expect(scene.fallbacks).toEqual([])
  })

  // Z_EFFECT_RESET_STATS sets the lowered stages to 0 with no animation, then says its line.
  it('resets the lowered stats and says the Z line, before the move', () => {
    const scene = zMoveScene(
      '|-unboost|p2a: Tyranitar|atk|2',
      'Calm Mind',
      '|-clearnegativeboost|p2a: Tyranitar|[zeffect]',
      '|-boost|p2a: Tyranitar|spa|1',
      '|-boost|p2a: Tyranitar|spd|1',
    )
    expect(scene.steps.slice(0, 7)).toEqual([
      ...zPowerOf('Tyranitar'),
      { op: 'stat', side: 'far', stat: 'atk', stages: 2, arrows: 'none' },
      'The opposing Tyranitar returned its decreased stats to normal using its Z-Power!',
      'The opposing Tyranitar used Calm Mind!',
    ])
  })

  // Z_EFFECT_FOLLOW_ME says STRINGID_PKMNCENTERATTENTION, Follow Me's own line.
  it('says the Z effect of Follow Me before the move', () => {
    const scene = zMoveScene(
      '|turn|2',
      'Destiny Bond',
      '|-singleturn|p2a: Tyranitar|move: Follow Me|[zeffect]',
      '|-singlemove|p2a: Tyranitar|Destiny Bond',
    )
    expect(scene.steps.slice(4, 7)).toEqual([
      'The opposing Tyranitar became the center of attention!',
      'The opposing Tyranitar used Destiny Bond!',
      moveOp('Destiny Bond'),
    ])
  })

  // Z_EFFECT_CURSE is Z_EFFECT_ATK_UP_1 for a Pokémon that is no Ghost: at +6 the Attack line of
  // `BattleScript_MoveEffectStatChange` says it won't rise, before the move.
  it('says a Z-Curse of a non-Ghost at +6 cannot raise Attack before the move', () => {
    const scene = zMoveScene(
      '|-setboost|p2a: Tyranitar|atk|6',
      'Curse',
      '|-boost|p2a: Tyranitar|atk|0',
      '|-unboost|p2a: Tyranitar|spe|1',
      '|-boost|p2a: Tyranitar|atk|0',
      '|-boost|p2a: Tyranitar|def|1',
    )
    const text = scene.steps.filter((step) => typeof step === 'string')
    expect(text).toEqual([
      'The opposing Tyranitar surrounded itself with its Z-Power!',
      "The opposing Tyranitar's Attack won't go any higher!",
      'The opposing Tyranitar used Curse!',
      "The opposing Tyranitar's Speed fell!",
      "The opposing Tyranitar's Attack won't go any higher!",
      "The opposing Tyranitar's Defense rose!",
    ])
  })

  it('raises Attack by a Z-Curse of a non-Ghost before the move', () => {
    const scene = zMoveScene(
      '|turn|2',
      'Curse',
      '|-boost|p2a: Tyranitar|atk|1|[zeffect]',
      '|-unboost|p2a: Tyranitar|spe|1',
      '|-boost|p2a: Tyranitar|atk|1',
      '|-boost|p2a: Tyranitar|def|1',
    )
    expect(scene.steps.slice(4, 7)).toEqual([
      expect.objectContaining({ op: 'stat', side: 'far', stat: 'atk', stages: 1 }),
      "The opposing Tyranitar's Attack rose!",
      'The opposing Tyranitar used Curse!',
    ])
  })

  // Z_EFFECT_RESTORE_REPLACEMENT_HP says STRINGID_ZMOVEHPTRAP with the user as B_SCR at the
  // move, and `BattleScript_HealReplacementZMove` plays the Wish heal, the line and the bar as
  // the next Pokémon comes in.
  it("says a Z-Memento's lines at the move and at the next Pokémon's heal", () => {
    const scene = gen7SceneOf(
      '|turn|2',
      '|-zpower|p2a: Tyranitar',
      '|move|p2a: Tyranitar|Z-Memento|p1a: Dugtrio|[anim]Memento',
      '|-activate|p2a: Tyranitar|healreplacement',
      '|-unboost|p1a: Dugtrio|atk|2',
      '|faint|p2a: Tyranitar',
      '|switch|p2a: Zapdos|Zapdos|50/100',
      '|-heal|p2a: Zapdos|100/100|[from] move: Memento|[zeffect]',
    )
    expect(scene.steps.slice(4, 6)).toEqual([
      "The opposing Tyranitar's HP was restored by the Z-Power!",
      'The opposing Tyranitar used Memento!',
    ])
    expect(scene.steps.slice(-3)).toEqual([
      { op: 'anim', side: 'far', anim: 'wishHeal' },
      "The opposing Zapdos's HP was restored by the Z-Power!",
      expect.objectContaining({ op: 'hp', side: 'far' }),
    ])
    expect(scene.fallbacks).toEqual([])
  })

  it('fails by name on a Z effect that no Z-Power plays', () => {
    expect(() =>
      gen7SceneOf('|turn|2', '|-start|p2a: Tyranitar|move: Focus Energy|[zeffect]'),
    ).toThrow(/the Z effect's line on log line \d+ \(the far side's Tyranitar\) follows no Z-Power/)
  })
})

describe('the G-Max side effects (#171)', () => {
  /** Tyranitar's G-Max `move` on Dugtrio, its hit, then `after`. */
  const gMaxScene = (move: string, ...after: string[]) =>
    gen8SceneOf(
      '|turn|2',
      `|move|p2a: Tyranitar|${move}|p1a: Dugtrio`,
      '|-damage|p1a: Dugtrio|50/100',
      ...after,
    )
  const textOf = (scene: ReturnType<typeof gen8SceneOf>) =>
    scene.steps.filter((step) => typeof step === 'string')

  // `BattleScript_MoveEffectSteelsurge`, and `BattleScript_DmgHazardsOnBattler` at a switch-in.
  it("says G-Max Steelsurge's line and its damage as the expansion does", () => {
    const scene = gMaxScene(
      'G-Max Steelsurge',
      '|-sidestart|p1: Alice|move: G-Max Steelsurge',
      '|switch|p1a: Skarmory|Skarmory|100/100',
      '|-damage|p1a: Skarmory|90/100|[from] G-Max Steelsurge',
    )
    expect(textOf(scene)).toContain(
      'Sharp-pointed pieces of steel started floating around your Pokémon!',
    )
    expect(scene.steps.slice(-2)).toEqual([
      expect.objectContaining({ op: 'hp', side: 'near' }),
      'The sharp steel bit into Skarmory!',
    ])
    expect(scene.fallbacks).toEqual([])
  })

  // `BattleScript_MoveEffectDamageNonTypes` and `BattleScript_DamageNonTypesContinues`; the
  // timer ends with no line, so the end keeps its listed stand-in.
  it("says G-Max Wildfire's start and its damage, and lists its end by name", () => {
    const scene = gMaxScene(
      'G-Max Wildfire',
      '|-sidestart|p1: Alice|G-Max Wildfire',
      '|-damage|p1a: Dugtrio|40/100|[from] G-Max Wildfire',
      '|-sideend|p1: Alice|G-Max Wildfire',
    )
    expect(textOf(scene).slice(-3)).toEqual([
      'Your Pokémon were surrounded by fire!',
      "Dugtrio is burning up within G-Max Wildfire's flames!",
      "Your side's G-Max Wildfire wore off!",
    ])
    const burning = "Dugtrio is burning up within G-Max Wildfire's flames!"
    const at = scene.steps.indexOf(burning)
    expect(scene.steps.slice(at, at + 3)).toEqual([
      burning,
      { op: 'hit', side: 'near', effectiveness: 'normal' },
      expect.objectContaining({ op: 'hp', side: 'near' }),
    ])
    expect(scene.fallbacks.map(({ kind, detail }) => [kind, detail])).toEqual([
      ['phrase', 'the game has no line for G-Max Wildfire ending on a side; our words show'],
    ])
  })
})
