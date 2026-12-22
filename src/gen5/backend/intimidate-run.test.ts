import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { cmd, constant } from './effect-testing.ts'
import { doublePlayed, said } from './hit-item-testing.ts'
import { GEN5_LINES } from './lines.ts'

// Intimidate's run (#225): HandlerIntimidateMemberIn keeps its pop-up open around one stat change
// of both foes. HandlerDefiant answers each drop as it is applied, inside the run, and a foe
// behind a doll gets ServerControl_StatChangeCore's line that it is not affected.
const [DUGTRIO, TYRANITAR, ZAPDOS] = [40, 10, 11]
const INTIMIDATE = '|-ability|p1a: Dugtrio|Intimidate|boost'

const popIn = (monId: number) => cmd('SC_ABILITY_POPUP_IN', monId)
const popOut = (monId: number) => cmd('SC_ABILITY_POPUP_OUT', monId)
const attack = () => constant('BATTLEMON_ATTACK_STAGE')
const drop = (monId: number) => {
  const args = [monId, attack(), 1]
  return [
    cmd('SC_OP_LOWER_STAT_STAGE', ...args),
    cmd('SC_STAT_DOWN_EFFECT', ...args),
    said(LINES.statFell, ...args),
  ]
}
const defiant = (monId: number) => {
  const args = [monId, attack(), 2]
  return [
    popIn(monId),
    cmd('SC_OP_RAISE_STAT_STAGE', ...args),
    cmd('SC_STAT_UP_EFFECT', ...args),
    said(LINES.statRose, ...args),
    popOut(monId),
  ]
}
const fallen = (who: string) => `|-unboost|${who}|atk|1`
const defies = (who: string) => [
  fallen(who),
  `|-ability|${who}|Defiant|boost`,
  `|-boost|${who}|atk|2`,
]
const TYRANITAR_AT = 'p2a: Tyranitar'
const ZAPDOS_AT = 'p2b: Zapdos'

const played = (...lines: string[]) => {
  const { commands, unplayed, lines: shown } = doublePlayed(INTIMIDATE, ...lines)
  expect(unplayed).toEqual([])
  expect(shown).toEqual(expect.arrayContaining(lines.map((_, at) => at + 1)))
  return commands.filter(({ command }) => command !== 'SC_HIDE_MSG_WINDOW')
}

describe('a Defiant raise inside the run', () => {
  it('stands between the drops, in its own pop-up', () => {
    expect(played(...defies(TYRANITAR_AT), fallen(ZAPDOS_AT))).toEqual([
      popIn(DUGTRIO),
      ...drop(TYRANITAR),
      ...defiant(TYRANITAR),
      ...drop(ZAPDOS),
      popOut(DUGTRIO),
    ])
  })

  it('closes the run after the raise of the last drop', () => {
    expect(played(fallen(TYRANITAR_AT), ...defies(ZAPDOS_AT))).toEqual([
      popIn(DUGTRIO),
      ...drop(TYRANITAR),
      ...drop(ZAPDOS),
      ...defiant(ZAPDOS),
      popOut(DUGTRIO),
    ])
  })

  it('answers each of two foes', () => {
    expect(played(...defies(TYRANITAR_AT), ...defies(ZAPDOS_AT))).toEqual([
      popIn(DUGTRIO),
      ...drop(TYRANITAR),
      ...defiant(TYRANITAR),
      ...drop(ZAPDOS),
      ...defiant(ZAPDOS),
      popOut(DUGTRIO),
    ])
  })
})

describe('a foe behind a doll', () => {
  const unaffected = (monId: number) => said(GEN5_LINES.doesNotAffect, monId)

  it('is not affected, before the other foe’s drop', () => {
    expect(played(`|-immune|${TYRANITAR_AT}`, fallen(ZAPDOS_AT))).toEqual([
      popIn(DUGTRIO),
      unaffected(TYRANITAR),
      ...drop(ZAPDOS),
      popOut(DUGTRIO),
    ])
  })

  it('is not affected, after it', () => {
    expect(played(fallen(TYRANITAR_AT), `|-immune|${ZAPDOS_AT}`)).toEqual([
      popIn(DUGTRIO),
      ...drop(TYRANITAR),
      unaffected(ZAPDOS),
      popOut(DUGTRIO),
    ])
  })

  // The control: an immunity to a move is no part of the run.
  it('leaves an immunity outside a run to the move', () => {
    const { commands, unplayed } = doublePlayed(
      INTIMIDATE,
      '|move|p1a: Dugtrio|Earthquake|p2b: Zapdos',
      `|-immune|${ZAPDOS_AT}`,
    )
    expect(commands.at(-1)).toEqual(said(GEN5_LINES.doesNotAffect, ZAPDOS))
    expect(unplayed).toEqual([])
  })
})
