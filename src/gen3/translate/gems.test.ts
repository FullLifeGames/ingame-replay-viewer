// A Gem's activation (#203): the pop-up of the item, the held item animation and its line, then the
// item is gone, all before the move's animation (`BattleScript_GemActivates`, run by
// `CancelerDamageCalc` after the targets not hit and before the berries that weaken the hit).
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { itemOf, moveOf } from '../tables/lookup'
import { doublesSceneOf, plain, sceneOf, streamOfLog, textOf } from '../testing'

const GEM = itemOf('Fire Gem').number
const GEM_LINE = '|-enditem|p1a: Dugtrio|Fire Gem|[from] gem|[move] Ember'
const STRENGTHENED = "The Fire Gem strengthened Dugtrio's power!"

describe('a Gem', () => {
  // Scene: Dugtrio uses Ember on Tyranitar with a Fire Gem; the log puts the item after the move line.
  it('plays before the move of a single target, and clears the item once', () => {
    const scene = sceneOf(
      '|move|p1a: Dugtrio|Ember|p2a: Tyranitar',
      GEM_LINE,
      '|-damage|p2a: Tyranitar|90/100',
    ).map(plain)

    expect(scene.slice(0, 6)).toEqual([
      'Dugtrio used Ember!',
      { op: 'itemPopUp', side: 'near', item: GEM, flush: false },
      { op: 'anim', side: 'near', anim: 'heldItemEffect' },
      STRENGTHENED,
      { op: 'item', side: 'near', slot: 0, item: 0 },
      { op: 'move', user: 'near', target: 'far', move: moveOf('Ember').number, animTurn: 0 },
    ])
    expect(scene[6]).toMatchObject({ op: 'hit', side: 'far' })
    expect(scene.filter((step) => typeof step !== 'string' && step.op === 'item')).toHaveLength(1)
    expect(scene.some((step) => typeof step === 'string' && step.includes('used up'))).toBe(false)
  })

  it('notes no fallback, since the game has the Gem', () => {
    const { fallbacks } = streamOfLog(
      '|move|p1a: Dugtrio|Ember|p2a: Tyranitar',
      GEM_LINE,
      '|-damage|p2a: Tyranitar|90/100',
    )
    expect(fallbacks.filter(({ line }) => line >= NEXT)).toEqual([])
  })

  it('plays for the far user with the far prefix', () => {
    const scene = sceneOf(
      '|move|p2a: Tyranitar|Ember|p1a: Dugtrio',
      '|-enditem|p2a: Tyranitar|Fire Gem|[from] gem|[move] Ember',
      '|-damage|p1a: Dugtrio|90/100',
    ).map(plain)

    expect(scene.slice(0, 4)).toEqual([
      'The opposing Tyranitar used Ember!',
      { op: 'itemPopUp', side: 'far', item: GEM, flush: false },
      { op: 'anim', side: 'far', anim: 'heldItemEffect' },
      "The Fire Gem strengthened the opposing Tyranitar's power!",
    ])
  })

  // Scene: an Earthquake with a Gem; the right foe protects. The game tells the target not
  // hit first, then the Gem, then the berry that weakens the hit, then the animation.
  it('comes after a target that protects itself and before a berry that weakens the hit', () => {
    const texts = textOf(
      doublesSceneOf(
        '|move|p1a: Dugtrio|Earthquake|p1b: Skarmory|[spread] p1b',
        '|-enditem|p1a: Dugtrio|Ground Gem|[from] gem|[move] Earthquake',
        '|-enditem|p1b: Skarmory|Charti Berry|[eat]',
        '|-enditem|p1b: Skarmory|Charti Berry|[weaken]',
        '|-activate|p2b: Zapdos|move: Protect',
        '|-damage|p1b: Skarmory|50/100',
      ),
    )

    expect(texts.slice(1)).toEqual([
      'The opposing Zapdos protected itself!',
      "The Ground Gem strengthened Dugtrio's power!",
      "Skarmory's Charti Berry lessened the damage it took!",
    ])
  })
})

// The pop-up of a Gem and of a berry that weakens a hit opens with the text box as it stands
// (`BattleScript_ItemPopUp_AttackerNoFlush`, #228); every other item empties it first.
describe('the text box under an item pop-up', () => {
  const flushesOf = (...lines: string[]) =>
    sceneOf(...lines).flatMap((step) => (step.op === 'itemPopUp' ? [step.flush] : []))

  it('stays for a berry that weakens the hit', () => {
    const lines = [
      '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar',
      '|-enditem|p2a: Tyranitar|Chople Berry|[eat]',
      '|-enditem|p2a: Tyranitar|Chople Berry|[weaken]',
      '|-damage|p2a: Tyranitar|50/100',
    ]
    expect(flushesOf(...lines)).toEqual([false])
  })

  it.each([
    ['a berry eaten for its heal', 'Sitrus Berry', '|[eat]'],
    ['an item used up', 'Berry Juice', ''],
  ])('empties for %s', (_, item, eaten) => {
    const end = `|-enditem|p1a: Dugtrio|${item}${eaten}`
    const heal = `|-heal|p1a: Dugtrio|80/100|[from] item: ${item}`
    expect(flushesOf(end, heal)).toEqual([true])
  })
})
