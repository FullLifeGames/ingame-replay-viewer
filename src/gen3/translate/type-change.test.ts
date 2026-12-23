import { describe, expect, it } from 'vitest'

import { noStateDetail, phraseDetail } from '../../script/details'
import { NEXT } from '../../script/testing'
import { moveOf } from '../tables/lookup'
import { pause, plain, popUp, sceneOf, streamOfLog } from '../testing'

// The file's first case, Libero, loads the translator's tables: it took 1.5 to 1.7 s and the 16
// other cases 35 ms or less each (three runs at a load of 7.7 to 8.9 on six cores, #130). Under a
// red rom:check's load it once missed vitest's 5 s default (wave 6), so both blocks take 30 s, as
// #92 gave the other slow specs.
const TRANSLATE_LIMIT = 30_000

// `BattleScript_ProteanActivates` of the expansion: the ability's pop-up, then
// STRINGID_PKMNCHANGEDTYPE with the holder as B_ATK and the type as B_BUFF1. The expansion says it
// before the move's animation (`CANCELER_PROTEAN` runs before `CANCELER_MOVE_ANIMATION`), and the
// scene says it there, after the move's "used" line (#197).
describe('a type change by an ability (#88)', { timeout: TRANSLATE_LIMIT }, () => {
  it.each(['Libero', 'Protean'])('says the change %s makes inside its pop-up', (ability) => {
    const lines = [
      '|move|p2a: Tyranitar|Bug Bite|p1a: Dugtrio',
      `|-start|p2a: Tyranitar|typechange|Bug|[from] ability: ${ability}`,
    ]
    expect(sceneOf(...lines).map(plain)).toEqual([
      'The opposing Tyranitar used Bug Bite!',
      pause('shortest', 1),
      popUp('far', ability, true),
      'The opposing Tyranitar transformed into the Bug type!',
      popUp('far', ability, false),
      { op: 'move', user: 'far', target: 'near', move: moveOf('Bug Bite').number, animTurn: 0 },
    ])
    expect(streamOfLog(...lines).fallbacks.filter(({ line }) => line >= NEXT)).toEqual([])
  })

  // The canceler runs before the miss, the immunity and the still move, so each says the change
  // and the move plays no animation it would not play anyway.
  it('plays no animation for a move into an immunity', () => {
    const scene = sceneOf(
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-start|p1a: Dugtrio|typechange|Ground|[from] ability: Protean',
      '|-immune|p2a: Tyranitar',
    ).map(plain)
    expect(scene).toEqual([
      'Dugtrio used Earthquake!',
      pause('shortest', 1),
      popUp('near', 'Protean', true),
      'Dugtrio transformed into the Ground type!',
      popUp('near', 'Protean', false),
      pause('short', 0),
      "It doesn't affect the opposing Tyranitar…",
    ])
  })

  it('says the change after a miss line with no animation', () => {
    const scene = sceneOf(
      '|move|p1a: Dugtrio|Stone Edge|p2a: Tyranitar|[miss]',
      '|-start|p1a: Dugtrio|typechange|Rock|[from] ability: Libero',
      '|-miss|p1a: Dugtrio|p2a: Tyranitar',
    ).map(plain)
    expect(scene.map((step) => (typeof step === 'string' ? step : step.op))).toEqual([
      'Dugtrio used Stone Edge!',
      'pause',
      'ability',
      'Dugtrio transformed into the Rock type!',
      'ability',
      'pause',
      'The opposing Tyranitar avoided the attack!',
    ])
  })

  it('names the type of the line on the near side', () => {
    const scene = sceneOf('|-start|p1a: Dugtrio|typechange|Dark|[from] ability: Libero')
    expect(scene.map(plain)[2]).toBe('Dugtrio transformed into the Dark type!')
  })
})

/** The PRINTs and the fallbacks of `lines` after the leads. */
function linesOf(...lines: string[]) {
  const stream = streamOfLog(...lines)
  return {
    texts: sceneOf(...lines)
      .filter(({ op }) => op === 'print')
      .map((instruction) => plain(instruction)),
    fallbacks: stream.fallbacks.filter(({ line }) => line >= NEXT),
  }
}

// The line follows the cause, as the expansion picks it (W1). `BattleScript_ColorChangeActivates`
// prints STRINGID_PKMNCHANGEDTYPEWITH with the holder as B_EFF and the move's type as B_BUFF1.
describe('a type change by its cause (#88)', { timeout: TRANSLATE_LIMIT }, () => {
  it('says Color Change in its own line inside its pop-up', () => {
    const line = '|-start|p2a: Tyranitar|typechange|Water|[from] ability: Color Change'
    expect(sceneOf(line).map(plain)).toEqual([
      popUp('far', 'Color Change', true),
      "The opposing Tyranitar's type changed to Water!",
      popUp('far', 'Color Change', false),
    ])
    expect(linesOf(line).fallbacks).toEqual([])
  })

  // Conversion, Conversion 2 and Camouflage print STRINGID_PKMNCHANGEDTYPE; Soak and Magic Powder
  // print STRINGID_TARGETCHANGEDTYPE, whose words are the same with the target as B_DEF. Showdown
  // logs all five with no cause.
  it('says a change with no cause as the moves that make one do', () => {
    const { texts, fallbacks } = linesOf(
      '|move|p1a: Dugtrio|Soak|p2a: Tyranitar',
      '|-start|p2a: Tyranitar|typechange|Water',
    )
    expect(texts).toEqual([
      'Dugtrio used Soak!',
      'The opposing Tyranitar transformed into the Water type!',
    ])
    expect(fallbacks).toEqual([])
  })

  // `BattleScript_EffectReflectType`: STRINGID_REFLECTTARGETSTYPE with the user as B_ATK and its
  // target as B_DEF. Showdown logs the change on the user with the target as `[of]` and no type.
  it('says Reflect Type with the Pokémon whose type it took', () => {
    const { texts, fallbacks } = linesOf(
      '|move|p1a: Dugtrio|Reflect Type|p2a: Tyranitar',
      '|-start|p1a: Dugtrio|typechange|[from] move: Reflect Type|[of] p2a: Tyranitar',
    )
    expect(texts).toEqual([
      'Dugtrio used Reflect Type!',
      'Dugtrio became the same type as the opposing Tyranitar!',
    ])
    expect(fallbacks).toEqual([])
  })

  // `BattleScript_EffectThirdType` (Trick-or-Treat, Forest's Curse): STRINGID_THIRDTYPEADDED with
  // the type as B_BUFF1 and the target as B_DEF.
  it("says the type Forest's Curse adds", () => {
    const { texts, fallbacks } = linesOf(
      "|move|p1a: Dugtrio|Forest's Curse|p2a: Tyranitar",
      "|-start|p2a: Tyranitar|typeadd|Grass|[from] move: Forest's Curse",
    )
    expect(texts).toEqual([
      "Dugtrio used Forest's Curse!",
      'Grass type was added to the opposing Tyranitar!',
    ])
    expect(fallbacks).toEqual([])
  })

  // `BattleScript_MimicryActivates`: the pop-up, then STRINGID_BATTLERTYPECHANGEDTO with the
  // holder as B_SCR and the terrain's type as B_BUFF1.
  it("says Mimicry's change inside its pop-up", () => {
    const line = '|-start|p1a: Dugtrio|typechange|Electric|[from] ability: Mimicry'
    expect(sceneOf(line).map(plain)).toEqual([
      popUp('near', 'Mimicry', true),
      "Dugtrio's type changed to Electric!",
      popUp('near', 'Mimicry', false),
    ])
    expect(linesOf(line).fallbacks).toEqual([])
  })

  // As its terrain ends, `TryToRevertMimicryAndFlags` gives the holder its types back with no
  // message; the stream holds no types, so the end is a mechanic note alone.
  it("says nothing as Mimicry's change ends", () => {
    const start = '|-start|p1a: Dugtrio|typechange|Electric|[from] ability: Mimicry'
    const ends = [
      '|-activate|p1a: Dugtrio|ability: Mimicry',
      '|-end|p1a: Dugtrio|typechange|[silent]',
    ]
    expect(sceneOf(start, ...ends).slice(sceneOf(start).length)).toEqual([])
    expect(linesOf(start, ...ends).fallbacks.map(({ kind, detail }) => ({ kind, detail }))).toEqual(
      [{ kind: 'mechanic', detail: noStateDetail('typechange', 'end') }],
    )
  })

  it('says the type Trick-or-Treat adds', () => {
    const { texts, fallbacks } = linesOf(
      '|move|p1a: Dugtrio|Trick-or-Treat|p2a: Tyranitar',
      '|-start|p2a: Tyranitar|typeadd|Ghost|[from] move: Trick-or-Treat',
    )
    expect(texts).toEqual([
      'Dugtrio used Trick-or-Treat!',
      'Ghost type was added to the opposing Tyranitar!',
    ])
    expect(fallbacks).toEqual([])
  })

  // The game says STRINGID_THIRDTYPEADDED for EFFECT_THIRD_TYPE alone; Showdown's own added types
  // carry no cause or another one.
  it.each([
    ['no cause', ''],
    ['Protean', '|[from] ability: Protean'],
  ])('lists a third type added with %s and says our line', (_, cause) => {
    const { texts, fallbacks } = linesOf(`|-start|p1a: Dugtrio|typeadd|Ghost${cause}`)
    expect(texts.at(-1)).toBe('Dugtrio is under added type!')
    expect(fallbacks.map(({ kind, detail }) => ({ kind, detail }))).toContainEqual({
      kind: 'phrase',
      detail: phraseDetail('an added type starting with Ghost'),
    })
  })

  // Burn Up and Double Shock log the types that remain, where the game says the move used up its
  // type. Neither prints as the type change's line.
  it.each([
    ['Fire', 'move: Burn Up'],
    ['Flying', 'move: Double Shock'],
  ])('lists the change to %s by %s and says our line', (type, cause) => {
    const { texts, fallbacks } = linesOf(`|-start|p1a: Dugtrio|typechange|${type}|[from] ${cause}`)
    expect(texts.at(-1)).toBe('Dugtrio is under type change!')
    expect(fallbacks.map(({ kind, detail }) => ({ kind, detail }))).toContainEqual({
      kind: 'phrase',
      detail: phraseDetail(`a type change starting with ${type}`),
    })
  })

  it.each(['Fire/Flying', '???'])('lists a change to %s and says our line', (type) => {
    const { texts, fallbacks } = linesOf(`|-start|p1a: Dugtrio|typechange|${type}`)
    expect(texts).toEqual(['Dugtrio is under type change!'])
    expect(fallbacks.map(({ kind, detail }) => ({ kind, detail }))).toEqual([
      { kind: 'phrase', detail: phraseDetail(`a type change starting with ${type}`) },
    ])
  })

  it('lists a Reflect Type that names no Pokémon to copy', () => {
    const { texts, fallbacks } = linesOf(
      '|-start|p1a: Dugtrio|typechange|[from] move: Reflect Type',
    )
    expect(texts).toEqual(['Dugtrio is under type change!'])
    expect(fallbacks.map(({ kind, detail }) => ({ kind, detail }))).toEqual([
      { kind: 'phrase', detail: phraseDetail('a type change starting') },
    ])
  })
})
