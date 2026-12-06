import { describe, expect, it } from 'vitest'

import { phraseDetail } from '../../script/details'
import { NEXT } from '../../script/testing'
import type { BattlerPosition } from '../stream/format'
import { doublesSceneOf, plain, popUp, sceneOf, streamOfLog, textOf } from '../testing'

/** The PRINTs and the fallbacks of `lines` after the leads. */
function linesOf(...lines: string[]) {
  return {
    texts: sceneOf(...lines)
      .filter(({ op }) => op === 'print')
      .map((instruction) => plain(instruction)),
    fallbacks: streamOfLog(...lines)
      .fallbacks.filter(({ line }) => line >= NEXT)
      .map(({ kind, detail }) => ({ kind, detail })),
  }
}

// An activation whose line names the Pokémon of `[of]` as well (#88, U1).
describe('an activation that names its source', () => {
  // `CancelerInfatuation` sets B_SCR to the Pokémon it loves, then `BattleScript_MoveUsedIsInLove`
  // prints STRINGID_PKMNINLOVE with the one in love as B_ATK.
  it.each([
    ['p2a: Tyranitar', 'p1a: Dugtrio', 'The opposing Tyranitar is in love with Dugtrio!'],
    ['p1a: Dugtrio', 'p2a: Tyranitar', 'Dugtrio is in love with the opposing Tyranitar!'],
  ])("says Attract's line each turn on %s for %s", (who, love, text) => {
    expect(linesOf(`|-activate|${who}|move: Attract|[of] ${love}`)).toEqual({
      texts: [text],
      fallbacks: [],
    })
  })

  // `BattleScript_EffectLockOn`, Mind Reader's too: STRINGID_PKMNTOOKAIM with the user as B_ATK
  // and its target as B_DEF.
  it.each(['Lock-On', 'Mind Reader'])('says that %s took aim at its target', (move) => {
    expect(
      linesOf(
        `|move|p1a: Dugtrio|${move}|p2a: Tyranitar`,
        `|-activate|p1a: Dugtrio|move: ${move}|[of] p2a: Tyranitar`,
      ),
    ).toEqual({
      texts: [`Dugtrio used ${move}!`, 'Dugtrio took aim at the opposing Tyranitar!'],
      fallbacks: [],
    })
  })

  // `BattleScript_SnatchedMove`: STRINGID_PKMNSNATCHEDMOVE with the snatcher as B_ATK and the
  // Pokémon it robbed as B_SCR.
  it('says that Snatch took the move of its source', () => {
    expect(linesOf('|-activate|p1a: Dugtrio|move: Snatch|[of] p2a: Tyranitar')).toEqual({
      texts: ["Dugtrio snatched the opposing Tyranitar's move!"],
      fallbacks: [],
    })
  })

  // `BattleScript_EffectGuardSplit` and `BattleScript_EffectPowerSplit` name their user alone, as
  // B_ATK, so a line without `[of]` says the same.
  it.each([
    ['Guard Split', 'Dugtrio shared its guard with the target!'],
    ['Power Split', 'Dugtrio shared its power with the target!'],
  ])('says the line of %s with its source or without', (move, text) => {
    for (const source of ['|[of] p2a: Tyranitar', '']) {
      expect(linesOf(`|-activate|p1a: Dugtrio|move: ${move}${source}`)).toEqual({
        texts: [text],
        fallbacks: [],
      })
    }
  })

  // `BattleScript_EffectSpeedSwap`: STRINGID_ATTACKERSWITCHEDSTATWITHTARGET with the user as B_ATK
  // and the stat's name as B_BUFF1, which `BS_SwapStats` fills.
  it('says the stat Speed Swap switched', () => {
    expect(linesOf('|-activate|p2a: Tyranitar|move: Speed Swap|[of] p1a: Dugtrio')).toEqual({
      texts: ['The opposing Tyranitar switched Speed with its target!'],
      fallbacks: [],
    })
  })

  // Infatuation ends as its source leaves the field, so the one in love loves the Pokémon out on
  // the other side.
  it('says the line of an Attract that names no source with the Pokémon across', () => {
    expect(linesOf('|-activate|p2a: Tyranitar|move: Attract')).toEqual({
      texts: ['The opposing Tyranitar is in love with Dugtrio!'],
      fallbacks: [],
    })
  })

  // Scene: in a double, Attract's line each turn names no source, and the right one caused it.
  it.each([
    ['its move', '|move|p1b: Skarmory|Attract|p2a: Tyranitar', '|-start|p2a: Tyranitar|Attract'],
    [
      'its ability',
      '|move|p2a: Tyranitar|Crunch|p1b: Skarmory',
      '|-start|p2a: Tyranitar|Attract|[from] ability: Cute Charm|[of] p1b: Skarmory',
    ],
  ])('says it with the Pokémon that caused it by %s', (_, ...lines) => {
    const scene = doublesSceneOf(
      ...lines,
      '|move|p1a: Dugtrio|Slash|p2b: Zapdos',
      '|-activate|p2a: Tyranitar|move: Attract',
    )

    expect(textOf(scene).at(-1)).toBe('The opposing Tyranitar is in love with Skarmory!')
  })

  it('keeps our listed line for an Attract with no source and no Pokémon across', () => {
    expect(linesOf('|faint|p1a: Dugtrio', '|-activate|p2a: Tyranitar|move: Attract')).toEqual({
      texts: ['Dugtrio fainted!', 'The opposing Tyranitar used Attract!'],
      fallbacks: [{ kind: 'phrase', detail: phraseDetail('Attract acting') }],
    })
  })
})

/** The ANIM of the hearts on the Pokémon in love (`VOLATILE_INFATUATION`, #146). */
const hearts = (side: BattlerPosition) => ({ op: 'anim', side, anim: 'infatuation' })

// Attract's hearts (#146): `volatileanimation BS_ATTACKER, VOLATILE_INFATUATION` plays the status
// animation `B_ANIM_STATUS_INFATUATION` on the one in love.
describe("Attract's hearts", () => {
  // `BattleScript_MoveUsedIsInLove`: the line, `waitmessage B_WAIT_TIME_LONG`, then the hearts.
  it.each([
    ['p2a: Tyranitar', 'p1a: Dugtrio', 'far'],
    ['p1a: Dugtrio', 'p2a: Tyranitar', 'near'],
  ] as const)("plays them on %s after Attract's line each turn", (who, love, side) => {
    const [line, ...rest] = sceneOf(`|-activate|${who}|move: Attract|[of] ${love}`).map(plain)

    expect(line).toMatch(/ is in love with /)
    expect(rest).toEqual([hearts(side)])
  })

  // `BattleScript_MoveUsedIsInLoveCantAttack` follows the hearts with its own line.
  it('plays them before the line of a Pokémon immobilized by love', () => {
    expect(
      sceneOf(
        '|-activate|p2a: Tyranitar|move: Attract|[of] p1a: Dugtrio',
        '|cant|p2a: Tyranitar|Attract',
      ).map(plain),
    ).toEqual([
      'The opposing Tyranitar is in love with Dugtrio!',
      hearts('far'),
      'The opposing Tyranitar is immobilized by love!',
    ])
  })

  it('plays them at the position of the one in love in a double', () => {
    expect(doublesSceneOf('|-activate|p2b: Zapdos|move: Attract|[of] p1a: Dugtrio')).toEqual([
      'The opposing Zapdos is in love with Dugtrio!',
      hearts('farRight'),
    ])
  })

  // `BattleScript_CuteCharmActivates`: the pop-up, the hearts on the attacker, then its line.
  it("plays them between Cute Charm's pop-up and its line", () => {
    const scene = sceneOf(
      '|move|p2a: Tyranitar|Crunch|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|50/100',
      '|-start|p2a: Tyranitar|Attract|[from] ability: Cute Charm|[of] p1a: Dugtrio',
    ).map(plain)

    expect(scene.slice(-4)).toEqual([
      popUp('near', 'Cute Charm', true),
      hearts('far'),
      'The opposing Tyranitar fell in love!',
      popUp('near', 'Cute Charm', false),
    ])
  })

  // `BattleScript_EffectAttract` plays the move's animation, which holds hearts of its own, then
  // says "fell in love!" with no volatile animation.
  it('plays none after the move Attract, whose animation shows its own', () => {
    expect(
      sceneOf('|move|p1a: Dugtrio|Attract|p2a: Tyranitar', '|-start|p2a: Tyranitar|Attract')
        .map(plain)
        .filter((step) => typeof step !== 'string' && step.op === 'anim'),
    ).toEqual([])
  })
})
