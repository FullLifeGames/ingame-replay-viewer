// Z-Moves as the game plays them (#131, #132), on Gen 7 logs: `CancelerZMoves` empties the
// text box, says the Z-Power line and plays the activation before the move's "used" line; a
// damaging Z-Move says the full-force line, a status one plays its Z effect first.
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { Gen3Error } from '../errors'
import { moveOf } from '../tables/lookup'
import { gen7SceneOf as zSceneOf, printWait } from '../testing'

const moveOp = (user: string, target: string, name: string) => ({
  op: 'move',
  user,
  target,
  move: moveOf(name).number,
  animTurn: 0,
})

const stat = (name: string, arrows: string) => ({
  op: 'stat',
  side: 'far',
  stat: name,
  stages: 1,
  arrows,
})

describe('a damaging Z-Move (#131)', () => {
  // `BattleScript_ZMoveActivateDamaging`: flushtextbox, STRINGID_ZPOWERSURROUNDS, the activation
  // with no `waitmessage` before it (#146), STRINGID_ZMOVEUNLEASHED; the attack string then names
  // the Z-Move.
  it('empties the text box, says the Z-Power and full-force lines, then uses the Z-Move', () => {
    const scene = zSceneOf(
      '|switch|p2a: Kyurem|Kyurem|100/100',
      '|-zpower|p2a: Kyurem',
      '|move|p2a: Kyurem|Subzero Slammer|p1a: Dugtrio|[zeffect]',
    )
    expect(scene.steps).toEqual([
      { op: 'flushTextBox' },
      printWait('none'),
      'The opposing Kyurem surrounded itself with its Z-Power!',
      { op: 'zPower', side: 'far' },
      'The opposing Kyurem unleashes its full-force Z-Move!',
      'The opposing Kyurem used Subzero Slammer!',
      moveOp('far', 'near', 'Subzero Slammer'),
    ])
  })

  // #132: Z_POWER plays B_ANIM_ZMOVE_ACTIVATE on the near side as on the far one.
  it('plays the activation and lists no gap', () => {
    const scene = zSceneOf(
      '|switch|p1a: Kyurem|Kyurem|100/100',
      '|-zpower|p1a: Kyurem',
      '|move|p1a: Kyurem|Subzero Slammer|p2a: Tyranitar|[zeffect]',
    )
    expect(scene.steps.slice(1, 5)).toEqual([
      printWait('none'),
      'Kyurem surrounded itself with its Z-Power!',
      { op: 'zPower', side: 'near' },
      'Kyurem unleashes its full-force Z-Move!',
    ])
    expect(scene.fallbacks).toEqual([])
  })

  it('fails by name on Z-Power that no Z-Move of its Pokémon follows', () => {
    expect(() =>
      zSceneOf(
        '|switch|p2a: Kyurem|Kyurem|100/100',
        '|-zpower|p2a: Kyurem',
        '|move|p2a: Kyurem|Ice Beam|p1a: Dugtrio',
      ),
    ).toThrow(
      // The -zpower line is the second after the leads, at index NEXT + 1: log line NEXT + 2.
      `the Z-Power on log line ${String(NEXT + 2)} (the far side's Kyurem) is followed by no Z-Move of its own`,
    )
  })
})

describe('a status Z-Move (#131)', () => {
  const VICTINI = '|switch|p2a: Victini|Victini|100/100'
  const RAISES = ['atk', 'def', 'spa', 'spd', 'spe'].map(
    (name) => `|-boost|p2a: Victini|${name}|1|[zeffect]`,
  )

  // `BattleScript_ZMoveActivateStatus`: the Z-Power line, the activation, `setzeffect`, then the
  // attack string with the base move. Z_EFFECT_ALL_STATS_UP_1 says STRINGID_ZMOVEALLSTATSUP and
  // raises the five stats (`BattleScript_AllStatsUpZMove`). Plan D4 and D5.
  it("plays Z-Celebrate's raises before it says it used Celebrate", () => {
    const scene = zSceneOf(
      VICTINI,
      '|-zpower|p2a: Victini',
      '|move|p2a: Victini|Z-Celebrate|p2a: Victini|[anim]Celebrate',
      ...RAISES,
    )
    expect(scene.steps).toEqual([
      { op: 'flushTextBox' },
      printWait('none'),
      'The opposing Victini surrounded itself with its Z-Power!',
      { op: 'zPower', side: 'far' },
      'The opposing Victini boosted its stats using its Z-Power!',
      stat('atk', 'several'),
      "The opposing Victini's Attack rose!",
      stat('def', 'none'),
      "The opposing Victini's Defense rose!",
      stat('spa', 'none'),
      "The opposing Victini's Sp. Atk rose!",
      stat('spd', 'none'),
      "The opposing Victini's Sp. Def rose!",
      stat('spe', 'none'),
      "The opposing Victini's Speed rose!",
      'The opposing Victini used Celebrate!',
      moveOp('far', 'far', 'Celebrate'),
    ])
    const raiseLines = [3, 4, 5, 6, 7].map((offset) => NEXT + offset)
    expect(scene.lines.filter((_, at) => at >= 5 && at < 15 && at % 2 === 1)).toEqual(raiseLines)
  })

  // Plan D7: a one-stat Z effect runs `BattleScript_MoveEffectStatChange`, with no Z line.
  it('says a one-stat Z effect by its stat line alone', () => {
    const scene = zSceneOf(
      VICTINI,
      '|-zpower|p2a: Victini',
      '|move|p2a: Victini|Z-Splash|p2a: Victini',
      '|-boost|p2a: Victini|atk|3|[zeffect]',
    )
    expect(scene.steps.slice(1, 6)).toEqual([
      printWait('none'),
      'The opposing Victini surrounded itself with its Z-Power!',
      { op: 'zPower', side: 'far' },
      { op: 'stat', side: 'far', stat: 'atk', stages: 3, arrows: 'one' },
      "The opposing Victini's Attack rose drastically!",
    ])
    expect(scene.steps[6]).toBe('The opposing Victini used Splash!')
  })

  // A stat at +6 says STRINGID_STATSWONTINCREASE inside the Z effect, in the queue's order: the
  // all-stats queue and the one-stat change alike (`IncreaseStat`, src/battle_stat_change.c).
  // The arrows play once, at the first stat that rises, for the whole queue (W1 of review-131).
  it.each([
    ['without', '|-boost|p2a: Victini|atk|0'],
    ['with', '|-boost|p2a: Victini|atk|0|[zeffect]'],
  ])(
    'a Z-Celebrate with one stat at +6 plays the other raises before its used line (%s [zeffect])',
    (_, limit) => {
      const scene = zSceneOf(
        VICTINI,
        '|-zpower|p2a: Victini',
        '|move|p2a: Victini|Z-Celebrate|p2a: Victini|[anim]Celebrate',
        limit,
        ...RAISES.slice(1),
        '|-activate|p2a: Victini|move: Celebrate',
      )
      expect(scene.steps).toEqual([
        { op: 'flushTextBox' },
        printWait('none'),
        'The opposing Victini surrounded itself with its Z-Power!',
        { op: 'zPower', side: 'far' },
        'The opposing Victini boosted its stats using its Z-Power!',
        "The opposing Victini's Attack won't go any higher!",
        stat('def', 'several'),
        "The opposing Victini's Defense rose!",
        stat('spa', 'none'),
        "The opposing Victini's Sp. Atk rose!",
        stat('spd', 'none'),
        "The opposing Victini's Sp. Def rose!",
        stat('spe', 'none'),
        "The opposing Victini's Speed rose!",
        'The opposing Victini used Celebrate!',
        moveOp('far', 'far', 'Celebrate'),
        'Congratulations, Alice!',
      ])
    },
  )

  it('says a one-stat Z effect at +6 before the used line', () => {
    const scene = zSceneOf(
      VICTINI,
      '|-zpower|p2a: Victini',
      '|move|p2a: Victini|Z-Splash|p2a: Victini',
      '|-boost|p2a: Victini|atk|0',
    )
    expect(scene.steps.slice(1, 7)).toEqual([
      printWait('none'),
      'The opposing Victini surrounded itself with its Z-Power!',
      { op: 'zPower', side: 'far' },
      "The opposing Victini's Attack won't go any higher!",
      'The opposing Victini used Splash!',
      moveOp('far', 'far', 'Splash'),
    ])
  })

  // `SetZEffect` skips Z_EFFECT_ALL_STATS_UP_1 when no stat can rise: no all-stats line and no
  // stat line.
  it('says neither the all-stats line nor a stat line with every stat at +6', () => {
    const scene = zSceneOf(
      VICTINI,
      '|-zpower|p2a: Victini',
      '|move|p2a: Victini|Z-Celebrate|p2a: Victini|[anim]Celebrate',
      ...['atk', 'def', 'spa', 'spd', 'spe'].map((name) => `|-boost|p2a: Victini|${name}|0`),
    )
    expect(scene.steps).toEqual([
      { op: 'flushTextBox' },
      printWait('none'),
      'The opposing Victini surrounded itself with its Z-Power!',
      { op: 'zPower', side: 'far' },
      'The opposing Victini used Celebrate!',
      moveOp('far', 'far', 'Celebrate'),
    ])
  })

  // The Z effect's run ends at the first stat line that is not its own: Z-Work Up raises Attack
  // and Work Up says the maxed Attack again after the used line.
  it("leaves the move's own stat lines after the used line", () => {
    const scene = zSceneOf(
      VICTINI,
      '|-zpower|p2a: Victini',
      '|move|p2a: Victini|Z-Work Up|p2a: Victini|[anim]Work Up',
      '|-boost|p2a: Victini|atk|0',
      '|-boost|p2a: Victini|atk|0',
      '|-boost|p2a: Victini|spa|1',
    )
    expect(scene.steps.filter((step) => typeof step === 'string')).toEqual([
      'The opposing Victini surrounded itself with its Z-Power!',
      "The opposing Victini's Attack won't go any higher!",
      'The opposing Victini used Work Up!',
      "The opposing Victini's Attack won't go any higher!",
      "The opposing Victini's Sp. Atk rose!",
    ])
  })

  it('fails by name on a Z effect raise that no Z-Power played', () => {
    const scene = () =>
      zSceneOf(
        VICTINI,
        '|move|p2a: Victini|Celebrate|p2a: Victini',
        '|-boost|p2a: Victini|atk|1|[zeffect]',
      )
    expect(scene).toThrow(Gen3Error)
    // The -boost line is the third after the leads, at index NEXT + 2: log line NEXT + 3.
    expect(scene).toThrow(
      `the Z effect's raise on log line ${String(NEXT + 3)} (the far side's Victini) follows no Z-Power`,
    )
  })
})

describe('a Z-Move through protection (#131)', () => {
  // `MoveEndProtectBypassEffects` calls `BattleScript_CouldntFullyProtect` as the move ends, after
  // the hit's result lines. Plan D10.
  it("says the target couldn't fully protect itself after the hit's lines", () => {
    const scene = zSceneOf(
      '|switch|p2a: Landorus|Landorus-Therian, M|100/100',
      '|-singleturn|p1a: Dugtrio|Protect',
      '|-zpower|p2a: Landorus',
      '|move|p2a: Landorus|Continental Crush|p1a: Dugtrio|[zeffect]',
      '|-supereffective|p1a: Dugtrio',
      '|-zbroken|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|60/100',
    )
    const after = scene.steps.slice(
      scene.steps.indexOf('The opposing Landorus used Continental Crush!'),
    )
    expect(after.filter((step) => typeof step === 'string')).toEqual([
      'The opposing Landorus used Continental Crush!',
      "It's super effective!",
      "Dugtrio couldn't fully protect itself and got hurt!",
    ])
    expect(after.at(-1)).toBe("Dugtrio couldn't fully protect itself and got hurt!")
  })

  it('says the line in place when no hit follows', () => {
    const scene = zSceneOf(
      '|switch|p2a: Landorus|Landorus-Therian, M|100/100',
      '|-zbroken|p1a: Dugtrio',
    )
    expect(scene.steps).toEqual(["Dugtrio couldn't fully protect itself and got hurt!"])
  })
})

describe('Celebrate (#131)', () => {
  // `BattleScript_EffectCelebrate` says STRINGID_CELEBRATEMESSAGE after the animation, and
  // B_PLAYER_NAME names the near player whichever side celebrates (plan D13).
  it.each([
    ['the far side', '|switch|p2a: Victini|Victini|100/100', 'p2a: Victini'],
    ['the near side', '|switch|p1a: Victini|Victini|100/100', 'p1a: Victini'],
  ])('congratulates the near player as %s celebrates', (_, switchIn, who) => {
    const scene = zSceneOf(
      switchIn,
      `|move|${who}|Celebrate|${who}`,
      `|-activate|${who}|move: Celebrate`,
    )
    expect(scene.steps.at(-1)).toBe('Congratulations, Alice!')
    expect(scene.fallbacks).toEqual([])
  })
})
