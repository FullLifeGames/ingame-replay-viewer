// A Dynamax's start and end as the pinned game plays them (#135, plan D3 to D5, D10), on Gen 8
// logs. `BattleScript_DynamaxBegins` empties the text box and says "Time to Dynamax!" (or
// "Time to Gigantamax!"), with no Pokémon named, since the pinned config leaves
// B_SHOW_DYNAMAX_MESSAGE FALSE; `BattleScript_DynamaxEnds` and `_Ret` empty it and say nothing.
// The growth and the shrink are a mechanic gap each; the silent heal after each plays its HP op.
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { mechanicGap } from '../fallbacks'
import { gen8SceneOf } from '../testing'

type Scene = ReturnType<typeof gen8SceneOf>

/** The steps that log line `line` gives. */
const stepsAt = (scene: Scene, line: number) =>
  scene.steps.filter((_, index) => scene.lines[index] === line)

const CRADILY = '|switch|p1a: Cradily|Cradily, L87, M|291/291'
const APPLETUN = '|switch|p2a: Appletun|Appletun, L86, F|300/300'

describe('a Dynamax that starts (#135)', () => {
  // `BattleScript_DynamaxBegins`: flushtextbox, STRINGID_TIMETODYNAMAX, then the growth.
  it('empties the text box and says "Time to Dynamax!" with the growth as a gap', () => {
    const scene = gen8SceneOf(
      CRADILY,
      '|turn|8',
      '|-start|p1a: Cradily|Dynamax|',
      '|-heal|p1a: Cradily|582/582|[silent]',
    )
    expect(stepsAt(scene, NEXT + 2)).toEqual([{ op: 'flushTextBox' }, 'Time to Dynamax!'])
    expect(scene.fallbacks).toEqual([{ line: NEXT + 2, ...mechanicGap('Dynamax', 'starting') }])
    expect(stepsAt(scene, NEXT + 3)).toEqual([{ op: 'hp', side: 'near', hp: 100 }])
  })

  // The game's line names no Pokémon, so the far side says the same (D3).
  it('says the same line on the far side', () => {
    const scene = gen8SceneOf(APPLETUN, '|turn|3', '|-start|p2a: Appletun|Dynamax|')
    expect(stepsAt(scene, NEXT + 2)).toEqual([{ op: 'flushTextBox' }, 'Time to Dynamax!'])
  })

  // `jumpifcangigantamax` takes STRINGID_TIMETOGIGANTAMAX (D5).
  it('says "Time to Gigantamax!" for a Gigantamax, with its growth as a gap', () => {
    const scene = gen8SceneOf(APPLETUN, '|turn|3', '|-start|p2a: Appletun|Dynamax|Gmax')
    expect(stepsAt(scene, NEXT + 2)).toEqual([{ op: 'flushTextBox' }, 'Time to Gigantamax!'])
    expect(scene.fallbacks).toEqual([{ line: NEXT + 2, ...mechanicGap('Gigantamax', 'starting') }])
  })
})

describe('a Dynamax that ends (#135)', () => {
  // `HandleEndTurnDynamax` runs `BattleScript_DynamaxEnds`: flushtextbox, the shrink, no line (D4).
  it('empties the text box after the upkeep and says nothing', () => {
    const scene = gen8SceneOf(
      CRADILY,
      '|turn|10',
      '|upkeep',
      '|-end|p1a: Cradily|Dynamax',
      '|-heal|p1a: Cradily|97/291|[silent]',
      '|turn|11',
    )
    expect(stepsAt(scene, NEXT + 3)).toEqual([{ op: 'flushTextBox' }])
    expect(scene.fallbacks).toEqual([{ line: NEXT + 3, ...mechanicGap('Dynamax', 'ending') }])
  })

  // The log ends the Dynamax before its side's switch; the switch plays as it does without it.
  it('empties the text box before a switch of its side, which plays as before', () => {
    const switchIn = '|switch|p2a: Toxapex|Toxapex, L78, F|206/206'
    const scene = gen8SceneOf(
      APPLETUN,
      '|turn|6',
      '|-end|p2a: Appletun|Dynamax',
      '|-heal|p2a: Appletun|300/300|[silent]',
      switchIn,
    )
    const plain = gen8SceneOf(APPLETUN, '|turn|6', switchIn)
    expect(stepsAt(scene, NEXT + 2)).toEqual([{ op: 'flushTextBox' }])
    expect(stepsAt(scene, NEXT + 4)).toEqual(stepsAt(plain, NEXT + 2))
    expect(scene.fallbacks).toEqual([{ line: NEXT + 2, ...mechanicGap('Dynamax', 'ending') }])
  })
})
