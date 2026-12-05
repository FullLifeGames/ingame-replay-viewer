// The pause before an ability pop-up (#134, plan §0): the battle scripts that pause before their
// pop-up in the pinned expansion get a PAUSE of that wait right before the ABILITY show, and every
// other pop-up opens at once. `scripts/gen3-pop-up-waits.test.ts` holds each label's pause against
// the tree.
import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { gen7SceneOf, pause, plain, popUp, sceneOf } from '../testing'
import { POP_UP_WAITS } from './pop-up-wait'

// The first case loads the translator's tables, which took over 1.5 s under load (type-change.test.ts).
const TRANSLATE_LIMIT = 30_000

const SHORT = pause('short')
const SHORTEST = pause('shortest')

describe('the pause before an ability pop-up (#134)', { timeout: TRANSLATE_LIMIT }, () => {
  it("pauses short before Drizzle's pop-up, as BattleScript_WeatherAbilityActivates does", () => {
    const scene = sceneOf('|-weather|RainDance|[from] ability: Drizzle|[of] p2a: Tyranitar')
    expect(scene.map(plain)).toEqual([
      SHORT,
      popUp('far', 'Drizzle', true),
      { op: 'weather', weather: 'rain' },
      'It started to rain!',
      { op: 'anim', side: 'near', anim: 'rainContinues' },
      popUp('far', 'Drizzle', false),
    ])
  })

  it("pauses short before Electric Surge's pop-up", () => {
    const scene = gen7SceneOf(
      '|switch|p1a: Tapu Koko|Tapu Koko|100/100',
      '|-fieldstart|move: Electric Terrain|[from] ability: Electric Surge|[of] p1a: Tapu Koko',
    )
    expect(scene.steps).toEqual([
      SHORT,
      popUp('near', 'Electric Surge', true),
      'An electric current ran across the battlefield!',
      popUp('near', 'Electric Surge', false),
    ])
  })

  it("pauses short before Trace's pop-up", () => {
    const scene = sceneOf(
      '|-ability|p2a: Tyranitar|Torrent|Trace|[from] ability: Trace|[of] p1a: Dugtrio',
    )
    expect(scene.map(plain)).toEqual([
      SHORT,
      popUp('far', 'Trace', true),
      "It traced Dugtrio's Torrent!",
      popUp('far', 'Trace', false),
    ])
  })

  it("opens Intimidate's pop-up at once and pauses short before Clear Body's under it", () => {
    const scene = sceneOf(
      '|-ability|p1a: Dugtrio|Intimidate|boost',
      '|-fail|p2a: Tyranitar|unboost|[from] ability: Clear Body|[of] p2a: Tyranitar',
    )
    expect(scene.map(plain)).toEqual([
      popUp('near', 'Intimidate', true),
      SHORT,
      popUp('far', 'Clear Body', true),
      "The opposing Tyranitar's stats were not lowered!",
      popUp('far', 'Clear Body', false),
      popUp('near', 'Intimidate', false),
    ])
  })

  it("pauses short before Insomnia's pop-up", () => {
    const scene = sceneOf('|-immune|p2a: Tyranitar|[from] ability: Insomnia')
    expect(scene.map(plain)).toEqual([
      SHORT,
      popUp('far', 'Insomnia', true),
      "It doesn't affect the opposing Tyranitar…",
      popUp('far', 'Insomnia', false),
    ])
  })

  it("pauses shortest before Libero's pop-up, as BattleScript_ProteanActivates does", () => {
    const scene = sceneOf('|-start|p1a: Dugtrio|typechange|Dark|[from] ability: Libero')
    expect(scene.map(plain)).toEqual([
      SHORTEST,
      popUp('near', 'Libero', true),
      'Dugtrio transformed into the Dark type!',
      popUp('near', 'Libero', false),
    ])
  })

  it.each([
    ['Intimidate', ['|-ability|p1a: Dugtrio|Intimidate|boost', '|-unboost|p2a: Tyranitar|atk|1']],
    ['Poison Heal', ['|-heal|p2a: Tyranitar|50/100 tox|[from] ability: Poison Heal']],
    ['Pressure', ['|-ability|p2a: Tyranitar|Pressure']],
  ])("opens %s's pop-up with no pause", (_, lines) => {
    const ops = sceneOf(...lines).map(({ op }) => op)
    expect(ops).toContain('ability')
    expect(ops).not.toContain('pause')
  })
})

describe('the table of the scripts that pause before their pop-up', () => {
  it('keys each script by its label in battle_scripts_1.s', () => {
    expect(Object.keys(POP_UP_WAITS).sort()).toEqual([
      'BattleScript_AbilityNoStatLoss',
      'BattleScript_ElectricSurgeActivates',
      'BattleScript_GrassySurgeActivates',
      'BattleScript_MistySurgeActivates',
      'BattleScript_PrintAbilityMadeIneffective',
      'BattleScript_ProteanActivates',
      'BattleScript_PsychicSurgeActivates',
      'BattleScript_TraceActivates',
      'BattleScript_WeatherAbilityActivates',
    ])
  })

  it("names each ability by @pkmn's id", () => {
    const ids = Object.values(POP_UP_WAITS).flatMap(({ abilities }) => [...abilities])
    expect(ids.length).toBeGreaterThan(0)
    expect(
      ids.filter((id) => Dex.abilities.get(id).id !== id || !Dex.abilities.get(id).exists),
    ).toEqual([])
  })
})
