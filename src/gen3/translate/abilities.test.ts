import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { moveOf } from '../tables/lookup'
import { gen9SceneOf, pause, plain, popUp, printWait, sceneOf, streamOfLog } from '../testing'

describe('ability pop-ups', () => {
  it('sends the leads out, then raises and plays Sand Stream inside its pop-up (X10)', () => {
    const result = streamOfLog(
      '|-weather|Sandstorm|[from] ability: Sand Stream|[of] p2a: Tyranitar',
    )
    const ops = result.instructions.map(({ instruction }) => instruction.op)
    expect(ops.slice(0, 6)).toEqual(['intro', 'print', 'print', 'sendOut', 'print', 'sendOut'])
    const scene = result.instructions.filter(({ line }) => line >= NEXT)
    expect(scene.map(({ instruction }) => plain(instruction))).toEqual([
      pause('short', 1),
      popUp('far', 'Sand Stream', true),
      { op: 'weather', weather: 'sand' },
      printWait('none'),
      'A sandstorm kicked up!',
      { op: 'anim', side: 'near', anim: 'sandstormContinues' },
      popUp('far', 'Sand Stream', false),
      { op: 'end', outcome: 'unknown' },
    ])
  })

  it('keeps Intimidate up over the drop it causes and the Clear Body that stops one', () => {
    const scene = sceneOf(
      '|-ability|p1a: Dugtrio|Intimidate|boost',
      '|-unboost|p2a: Tyranitar|atk|1',
      '|switch|p2a: Metagross|Metagross|100/100',
      '|-ability|p1a: Dugtrio|Intimidate|boost',
      '|-fail|p2a: Metagross|unboost|[from] ability: Clear Body|[of] p2a: Metagross',
    )
    expect(scene.map(plain)).toEqual([
      popUp('near', 'Intimidate', true),
      { op: 'stat', side: 'far', stat: 'atk', stages: -1, arrows: 'one' },
      "The opposing Tyranitar's Attack fell!",
      popUp('near', 'Intimidate', false),
      'Bob withdrew Tyranitar!',
      { op: 'withdraw', side: 'far' },
      'Bob sent out Metagross!',
      { op: 'switchIn', side: 'far', slot: 1, hp: 100, status: 'none' },
      popUp('near', 'Intimidate', true),
      pause('short', 1),
      popUp('far', 'Clear Body', true),
      "The opposing Metagross's stats were not lowered!",
      popUp('far', 'Clear Body', false),
      popUp('near', 'Intimidate', false),
    ])
  })

  // Intimidate on a Pokémon at -6 logs a drop of 0 (Charm at -6 does so in gen3ou-2717081342).
  it("keeps Intimidate up over a stat that won't go any lower", () => {
    const scene = sceneOf(
      '|-ability|p1a: Dugtrio|Intimidate|boost',
      '|-unboost|p2a: Tyranitar|atk|0',
    )
    expect(scene.map(plain)).toEqual([
      popUp('near', 'Intimidate', true),
      "The opposing Tyranitar's Attack won't go any lower!",
      popUp('near', 'Intimidate', false),
    ])
  })

  it('shows an ability with its line, or alone where the game has none', () => {
    const scene = sceneOf(
      '|-ability|p2a: Tyranitar|Pressure',
      '|-ability|p2a: Tyranitar|Sand Stream',
    )
    expect(scene.map(plain)).toEqual([
      popUp('far', 'Pressure', true),
      'The opposing Tyranitar is exerting its pressure!',
      popUp('far', 'Pressure', false),
      popUp('far', 'Sand Stream', true),
      popUp('far', 'Sand Stream', false),
    ])
  })

  it('wraps the damage, heals and immunities an ability causes in its pop-up', () => {
    const scene = sceneOf(
      '|-damage|p1a: Dugtrio|90/100|[from] ability: Rough Skin|[of] p2a: Tyranitar',
      '|-heal|p2a: Tyranitar|100/100|[from] ability: Volt Absorb|[of] p1a: Dugtrio',
      '|-immune|p1a: Dugtrio|[from] ability: Levitate',
    )
    expect(scene.map(plain)).toEqual([
      popUp('far', 'Rough Skin', true),
      { op: 'hp', side: 'near', hp: 90 },
      "Dugtrio was hurt by the opposing Tyranitar's Rough Skin!",
      popUp('far', 'Rough Skin', false),
      // BattleScript_MoveHPDrain and Levitate's block pause before their pop-ups (#172, #228).
      pause('short', 1),
      popUp('far', 'Volt Absorb', true),
      { op: 'hp', side: 'far', hp: 100 },
      'The opposing Tyranitar had its HP restored.',
      popUp('far', 'Volt Absorb', false),
      pause('short', 1),
      popUp('near', 'Levitate', true),
      "It doesn't affect Dugtrio…",
      popUp('near', 'Levitate', false),
    ])
  })

  // `BattleScript_SwitchInAbilityMsg` prints these three inside the pop-up (#164).
  it.each([
    ['Mold Breaker', 'The opposing Tyranitar breaks the mold!'],
    ['Teravolt', 'The opposing Tyranitar is radiating a bursting aura!'],
    ['Turboblaze', 'The opposing Tyranitar is radiating a blazing aura!'],
  ])("says %s's line inside its pop-up", (name, line) => {
    expect(sceneOf(`|-ability|p2a: Tyranitar|${name}`).map(plain)).toEqual([
      popUp('far', name, true),
      line,
      popUp('far', name, false),
    ])
  })

  // `BattleScript_TraceActivates`: the pop-up shows the holder's own ability, Trace, then the line;
  // `settracedability` gives it the ability taken after that (#164).
  it.each([
    {
      line: '|-ability|p2a: Tyranitar|Intimidate|Trace|[from] ability: Trace|[of] p1a: Dugtrio',
      side: 'far' as const,
      text: "It traced Dugtrio's Intimidate!",
    },
    {
      line: '|-ability|p1a: Dugtrio|Sand Stream|Trace|[from] ability: Trace|[of] p2a: Tyranitar',
      side: 'near' as const,
      text: "It traced the opposing Tyranitar's Sand Stream!",
    },
  ])("names Trace in its pop-up and says the game's line on the $side side", (scene) => {
    expect(sceneOf(scene.line).map(plain)).toEqual([
      pause('short', 3),
      popUp(scene.side, 'Trace', true),
      scene.text,
      popUp(scene.side, 'Trace', false),
    ])
  })

  // Own Tempo: `BattleScript_OwnTempoPrevents` runs before `attackanimation`, and Swagger's
  // `BattleScript_SwaggerOwnTempoPrevents` after the animation and the raise (#37).
  it('shows Own Tempo stopping confusion in place of a Confuse Ray', () => {
    const scene = sceneOf(
      '|move|p1a: Dugtrio|Confuse Ray|p2a: Tyranitar',
      '|-immune|p2a: Tyranitar|confusion|[from] ability: Own Tempo',
    )
    expect(scene.map(plain)).toEqual([
      'Dugtrio used Confuse Ray!',
      popUp('far', 'Own Tempo', true),
      'The opposing Tyranitar cannot be confused!',
      popUp('far', 'Own Tempo', false),
    ])
  })

  it('shows Own Tempo stopping confusion after a Swagger raised the stat', () => {
    const scene = sceneOf(
      '|move|p1a: Dugtrio|Swagger|p2a: Tyranitar',
      '|-boost|p2a: Tyranitar|atk|2',
      '|-immune|p2a: Tyranitar|confusion|[from] ability: Own Tempo',
    )
    expect(scene.map(plain)).toEqual([
      'Dugtrio used Swagger!',
      { op: 'move', user: 'near', target: 'far', move: moveOf('Swagger').number, animTurn: 0 },
      { op: 'stat', side: 'far', stat: 'atk', stages: 2, arrows: 'one' },
      "The opposing Tyranitar's Attack rose sharply!",
      popUp('far', 'Own Tempo', true),
      'The opposing Tyranitar cannot be confused!',
      popUp('far', 'Own Tempo', false),
    ])
  })

  it('shows Truant before the Pokémon loafs around', () => {
    expect(sceneOf('|cant|p2a: Tyranitar|ability: Truant').map(plain)).toEqual([
      popUp('far', 'Truant', true),
      'The opposing Tyranitar is loafing around!',
      popUp('far', 'Truant', false),
    ])
  })

  it('gives an ability the expansion lacks a line of text and no pop-up', () => {
    const result = streamOfLog(
      '|-ability|p2a: Tyranitar|Mountaineer',
      '|-damage|p1a: Dugtrio|90/100|[from] ability: Mountaineer|[of] p2a: Tyranitar',
    )
    const scene = result.instructions.filter(({ line }) => line >= NEXT)
    expect(scene.map(({ instruction }) => plain(instruction))).toEqual([
      "The opposing Tyranitar's Mountaineer took effect!",
      { op: 'hp', side: 'near', hp: 90 },
      "Dugtrio was hurt by the opposing Tyranitar's Mountaineer!",
      { op: 'end', outcome: 'unknown' },
    ])
    expect(result.fallbacks.map(({ line, kind }) => [line, kind])).toEqual([
      [NEXT, 'ability'],
      [NEXT + 1, 'ability'],
    ])
  })

  // Champions' Special Order (#168): the pinned expansion has no ABILITY_SPECIAL_ORDER, so its
  // name stands in a line of text and its boost plays as any other.
  it('lists Special Order by name and shows it with no pop-up', () => {
    const result = streamOfLog(
      '|-ability|p2a: Tyranitar|Special Order|boost',
      '|-boost|p2a: Tyranitar|spa|1',
    )
    const scene = result.instructions.filter(({ line }) => line >= NEXT)
    expect(scene.map(({ instruction }) => plain(instruction))).toEqual([
      "The opposing Tyranitar's Special Order took effect!",
      { op: 'stat', side: 'far', stat: 'spa', stages: 1, arrows: 'one' },
      "The opposing Tyranitar's Sp. Atk rose!",
      { op: 'end', outcome: 'unknown' },
    ])
    expect(result.fallbacks).toEqual([
      { line: NEXT, kind: 'ability', detail: expect.stringContaining('Special Order') as string },
    ])
  })
})

// The expansion's `BattleScript_SwitchInAbilityMsg` with B_MSG_SWITCHIN_NEUTRALIZING_GAS, and
// `BattleScript_NeutralizingGasExits`, which prints its line with no pop-up.
describe('Neutralizing Gas', () => {
  it("fills the area inside its pop-up and wears off in the game's words", () => {
    const result = streamOfLog(
      '|-ability|p1a: Dugtrio|Neutralizing Gas',
      '|-end|p1a: Dugtrio|ability: Neutralizing Gas',
    )
    const scene = result.instructions.filter(({ line }) => line >= NEXT)
    expect(scene.map(({ instruction }) => plain(instruction))).toEqual([
      popUp('near', 'Neutralizing Gas', true),
      'Neutralizing gas filled the area!',
      popUp('near', 'Neutralizing Gas', false),
      'The effects of the neutralizing gas wore off!',
      { op: 'end', outcome: 'unknown' },
    ])
    expect(result.fallbacks.filter(({ line }) => line >= NEXT)).toEqual([])
  })
})

// gen9ou-2719643813: Magician's holder takes the item of the Pokémon it hit, which the log names by
// `[of]` (#163). Frisk is the one item cause whose holder is `[of]` (frisk-mummy.test.ts).
describe('Magician', () => {
  const EARTHQUAKE = '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar'
  const takes = (of: string) => `|-item|p1a: Dugtrio|Leftovers|[from] ability: Magician|[of] ${of}`
  const popUps = (scene: ReturnType<typeof gen9SceneOf>, line: number) =>
    scene.steps.filter(
      (step, index) =>
        scene.lines[index] === line && typeof step === 'object' && step.op === 'ability',
    )

  it('shows its pop-up on the side that takes the item, with the foe out', () => {
    const scene = gen9SceneOf(EARTHQUAKE, '|-damage|p2a: Tyranitar|40/100', takes('p2a: Tyranitar'))
    expect(popUps(scene, NEXT + 2)).toEqual([
      popUp('near', 'Magician', true),
      popUp('near', 'Magician', false),
    ])
  })

  it('shows its pop-up on the side that takes the item, with the foe fainted', () => {
    const scene = gen9SceneOf(
      EARTHQUAKE,
      '|-damage|p2a: Tyranitar|0 fnt',
      '|faint|p2a: Tyranitar',
      takes('p2: Tyranitar'),
    )
    expect(popUps(scene, NEXT + 3)).toEqual([
      popUp('near', 'Magician', true),
      popUp('near', 'Magician', false),
    ])
  })
})
