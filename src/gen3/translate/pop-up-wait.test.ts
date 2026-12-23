// The pause before an ability pop-up (#134, plan §0, #172): the battle scripts that pause before
// their pop-up in the pinned expansion get a PAUSE of that wait right before the ABILITY show, and
// every other pop-up opens at once. `scripts/gen3-pop-up-waits.test.ts` holds each label's pause
// against the tree.
import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { gen9ScriptOf } from '../../script/testing'
import {
  gen7SceneOf,
  gen9SceneOf,
  pause,
  plain,
  popUp,
  printWait,
  restoreBg,
  sceneOf,
  terrain,
} from '../testing'
import { pauseBefore, POP_UP_WAITS } from './pop-up-wait'

// The first case loads the translator's tables, which took over 1.5 s under load (type-change.test.ts).
const TRANSLATE_LIMIT = 30_000

// Each PAUSE leads its pop-up by the commands its script runs between them, less one (#172): two
// for a plain `call BattleScript_AbilityPopUp`, four through `BattleScript_AbilityPopUpScripting`.
const SHORT = pause('short', 1)
const SHORTEST = pause('shortest', 1)
const FIVE = pause('five', 3)

/** The steps of a Gen 9 log up to its first ABILITY show, with that show. */
function untilPopUp(...lines: string[]) {
  const { steps } = gen9SceneOf(...lines)
  const at = steps.findIndex((step) => typeof step === 'object' && step.op === 'ability')
  return steps.slice(0, at + 1)
}

describe('the pause before an ability pop-up (#134)', { timeout: TRANSLATE_LIMIT }, () => {
  it("pauses short before Drizzle's pop-up, as BattleScript_WeatherAbilityActivates does", () => {
    const scene = sceneOf('|-weather|RainDance|[from] ability: Drizzle|[of] p2a: Tyranitar')
    expect(scene.map(plain)).toEqual([
      SHORT,
      popUp('far', 'Drizzle', true),
      { op: 'weather', weather: 'rain' },
      printWait('none'),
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
      terrain('electric'),
      SHORT,
      popUp('near', 'Electric Surge', true),
      'An electric current ran across the battlefield!',
      restoreBg('near'),
      popUp('near', 'Electric Surge', false),
    ])
  })

  it("pauses short before Trace's pop-up, which BattleScript_AbilityPopUpScripting opens", () => {
    const scene = sceneOf(
      '|-ability|p2a: Tyranitar|Torrent|Trace|[from] ability: Trace|[of] p1a: Dugtrio',
    )
    expect(scene.map(plain)).toEqual([
      pause('short', 3),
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
    // BattleScript_SwitchInAbilityMsg, not the pause 5 script no C file names (#172).
    ['Anticipation', ['|-ability|p2a: Tyranitar|Anticipation']],
  ])("opens %s's pop-up with no pause", (_, lines) => {
    const ops = sceneOf(...lines).map(({ op }) => op)
    expect(ops).toContain('ability')
    expect(ops).not.toContain('pause')
  })
})

describe('the pause before the pop-ups #172 names', { timeout: TRANSLATE_LIMIT }, () => {
  const MIRAIDON = '|switch|p1a: Miraidon|Miraidon|100/100'

  it("pauses short before Hadron Engine's pop-up, as BattleScript_HadronEngineActivates does", () => {
    const line =
      '|-fieldstart|move: Electric Terrain|[from] ability: Hadron Engine|[of] p1a: Miraidon'
    expect(untilPopUp(MIRAIDON, line)).toEqual([
      terrain('electric'),
      SHORT,
      popUp('near', 'Hadron Engine', true),
    ])
  })

  it("pauses short before Orichalcum Pulse's pop-up, with a command more before the call", () => {
    const koraidon = '|switch|p1a: Koraidon|Koraidon|100/100'
    const line = '|-weather|SunnyDay|[from] ability: Orichalcum Pulse|[of] p1a: Koraidon'
    expect(untilPopUp(koraidon, line)).toEqual([
      pause('short', 2),
      popUp('near', 'Orichalcum Pulse', true),
    ])
  })

  it("pauses short before Seed Sower's pop-up", () => {
    const arboliva = '|switch|p1a: Arboliva|Arboliva|100/100'
    const line = '|-fieldstart|move: Grassy Terrain|[from] ability: Seed Sower|[of] p1a: Arboliva'
    expect(untilPopUp(arboliva, line)).toEqual([
      terrain('grassy'),
      SHORT,
      popUp('near', 'Seed Sower', true),
    ])
  })

  it.each([
    [
      'Water Absorb at full HP, BattleScript_AbilityProtectedTarget',
      'Vaporeon',
      'Surf',
      'Water Absorb',
    ],
    ['Flash Fire once boosted, BattleScript_FlashFireBoost', 'Heatran', 'Fire Blast', 'Flash Fire'],
    [
      'Sturdy against a one-hit KO, BattleScript_SturdyPreventsOHKO',
      'Skarmory',
      'Fissure',
      'Sturdy',
    ],
    ['Soundproof, BattleScript_AbilityProtectedTarget', 'Kommo-o', 'Boomburst', 'Soundproof'],
  ])('pauses short before the block of %s', (_, species, move, ability) => {
    const steps = untilPopUp(
      `|switch|p1a: ${species}|${species}|100/100`,
      `|move|p2a: Tyranitar|${move}|p1a: ${species}`,
      `|-immune|p1a: ${species}|[from] ability: ${ability}`,
    )
    expect(steps.slice(-2)).toEqual([SHORT, popUp('near', ability, true)])
  })

  it("pauses short before Water Absorb's heal, as BattleScript_MoveHPDrain does", () => {
    const steps = untilPopUp(
      '|switch|p1a: Vaporeon|Vaporeon|50/100',
      '|move|p2a: Tyranitar|Surf|p1a: Vaporeon',
      '|-heal|p1a: Vaporeon|75/100|[from] ability: Water Absorb|[of] p2a: Tyranitar',
    )
    expect(steps.slice(-2)).toEqual([SHORT, popUp('near', 'Water Absorb', true)])
  })

  it.each([
    [
      'Hyper Cutter',
      '|-fail|p1a: Kingler|unboost|Attack|[from] ability: Hyper Cutter|[of] p1a: Kingler',
    ],
    [
      'Inner Focus',
      '|-fail|p1a: Kingler|unboost|Attack|[from] ability: Inner Focus|[of] p1a: Kingler',
    ],
  ])(
    "pauses short before %s's block, as BattleScript_AbilityNoSpecificStatLoss does",
    (ability, line) => {
      const steps = untilPopUp('|switch|p1a: Kingler|Kingler|100/100', line)
      expect(steps).toEqual([SHORT, popUp('near', ability, true)])
    },
  )

  it.each([
    ['Shields Down', '|switch|p1a: Minior|Minior-Meteor|100/100', 'Minior|Minior'],
    ['Schooling', '|switch|p1a: Wishiwashi|Wishiwashi|100/100', 'Wishiwashi|Wishiwashi-School'],
    ['Stance Change', '|switch|p1a: Aegislash|Aegislash|100/100', 'Aegislash|Aegislash-Blade'],
  ])(
    "pauses 5 frames before %s's form change, as BattleScript_BattlerFormChange does",
    (ability, lead, forme) => {
      const line = `|-formechange|p1a: ${forme}||[from] ability: ${ability}`
      expect(untilPopUp(lead, line)).toEqual([FIVE, popUp('near', ability, true)])
    },
  )

  it("opens Zen Mode's pop-up at once, as BattleScript_ZenMode does", () => {
    const lead = '|switch|p1a: Darmanitan|Darmanitan|100/100'
    const line = '|-formechange|p1a: Darmanitan|Darmanitan-Zen||[from] ability: Zen Mode'
    expect(untilPopUp(lead, line)).toEqual([popUp('near', 'Zen Mode', true)])
  })

  // The stream opens no pop-up for these lines yet (#171); the row waits for the step that does.
  it.each([
    ['|-activate|p1a: Dugtrio|ability: Sturdy', 'Sturdy', pause('shortest', 2)],
    ['|-activate|p1a: Dugtrio|ability: Hadron Engine', 'Hadron Engine', SHORT],
    ['|-activate|p1a: Dugtrio|ability: Orichalcum Pulse', 'Orichalcum Pulse', SHORT],
    ['|-start|p1a: Dugtrio|ability: Flash Fire', 'Flash Fire', SHORT],
    ['|-activate|p1a: Dugtrio|ability: Emergency Exit', 'Emergency Exit', FIVE],
    [
      '|move|p1a: Dugtrio|Stealth Rock|p2a: Tyranitar|[from] ability: Magic Bounce',
      'Magic Bounce',
      SHORT,
    ],
  ])('gives the event of %s the pause of its script', (line, ability, { wait, lead }) => {
    const event = gen9ScriptOf(line).events.at(-1)
    expect(event === undefined ? undefined : pauseBefore(event, ability)).toEqual({ wait, lead })
  })
})

describe('the table of the scripts that pause before their pop-up', () => {
  it('keys each script by its label in battle_scripts_1.s', () => {
    expect(Object.keys(POP_UP_WAITS).sort()).toEqual([
      'BattleScript_AbilityNoSpecificStatLoss',
      'BattleScript_AbilityNoStatLoss',
      'BattleScript_AbilityProtectedTarget',
      'BattleScript_AbilityProtectsDoesntAffectRet',
      'BattleScript_BattleBondActivatesOnMoveEndAttacker',
      'BattleScript_BattlerFormChange',
      'BattleScript_BattlerFormChangeWithString',
      'BattleScript_ElectricSurgeActivates',
      'BattleScript_EmergencyExit',
      'BattleScript_FlashFireBoost',
      'BattleScript_GrassySurgeActivates',
      'BattleScript_HadronEngineActivates',
      'BattleScript_HadronEngineActivatesInTerrain',
      'BattleScript_MagicBounce',
      'BattleScript_MistySurgeActivates',
      'BattleScript_MoveHPDrain',
      'BattleScript_NotAffectedAbilityPopUp',
      'BattleScript_OrichalcumPulseActivates',
      'BattleScript_OrichalcumPulseActivatesInSun',
      'BattleScript_PowderMoveNoEffect',
      'BattleScript_PrintAbilityMadeIneffective',
      'BattleScript_ProteanActivates',
      'BattleScript_PsychicSurgeActivates',
      'BattleScript_SeedSowerActivates',
      'BattleScript_SturdiedMsg',
      'BattleScript_SturdyPreventsOHKO',
      'BattleScript_TargetFormChangeWithString',
      'BattleScript_TraceActivates',
      'BattleScript_WeatherAbilityActivates',
      'BattleScript_ZeroToHeroActivates',
    ])
  })

  // A row with forms (#171) comes first in the table, so its forms take it over a row without.
  it('gives no event kind, ability and form to two rows', () => {
    const pairs = Object.values(POP_UP_WAITS).flatMap(({ kinds, abilities, into }) =>
      kinds.flatMap((kind) => abilities.map((id) => `${kind} ${id} ${String(into)}`)),
    )
    expect(pairs.filter((pair, at) => pairs.indexOf(pair) !== at)).toEqual([])
  })

  it("names each ability by @pkmn's id", () => {
    const ids = Object.values(POP_UP_WAITS).flatMap(({ abilities }) => [...abilities])
    expect(ids.length).toBeGreaterThan(0)
    expect(
      ids.filter((id) => Dex.abilities.get(id).id !== id || !Dex.abilities.get(id).exists),
    ).toEqual([])
  })
})
