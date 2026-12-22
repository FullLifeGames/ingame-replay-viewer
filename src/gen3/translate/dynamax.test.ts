// A Dynamax's start and end as the pinned game plays them (#135, plan D3 to D5, D10; #136, D4 and
// D8), on Gen 8 logs. `BattleScript_DynamaxBegins` empties the text box and says "Time to Dynamax!"
// (or "Time to Gigantamax!"), with no Pokémon named, since the pinned config leaves
// B_SHOW_DYNAMAX_MESSAGE FALSE, and then grows the Pokémon: DYNAMAX. `BattleScript_DynamaxEnds` and
// `_Ret` empty it, say nothing and play the form change: DYNAMAX_END. On a switch and at a faint
// the game ends the Dynamax where the log does not: after "come back!" and before the faint.
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { mechanicGap } from '../fallbacks'
import { gen8SceneOf, printWait } from '../testing'

type Scene = ReturnType<typeof gen8SceneOf>

/** The steps that log line `line` gives. */
const stepsAt = (scene: Scene, line: number) =>
  scene.steps.filter((_, index) => scene.lines[index] === line)

/** The steps in output order, each with the log line it came from. */
const placed = (scene: Scene) => scene.steps.map((step, index) => [scene.lines[index], step])

const CRADILY = '|switch|p1a: Cradily|Cradily, L87, M|291/291'
const APPLETUN = '|switch|p2a: Appletun|Appletun, L86, F|300/300'
const TOXAPEX = '|switch|p2a: Toxapex|Toxapex, L78, F|206/206'

/** The ops of `BattleScript_DynamaxEnds_Ret` on `side`: the empty text box, the end, the pause. */
const endsOn = (side: 'near' | 'far') => [
  { op: 'flushTextBox' },
  { op: 'dynamaxEnd', side },
  { op: 'pause', wait: 'short', lead: 0 },
]

describe('a Dynamax that starts (#135, #136)', () => {
  // `BattleScript_DynamaxBegins`: flushtextbox, STRINGID_TIMETODYNAMAX, `waitmessage
  // B_WAIT_TIME_MED` (#146), then the growth.
  it('empties the text box, says "Time to Dynamax!" and grows the Pokémon', () => {
    const scene = gen8SceneOf(
      CRADILY,
      '|turn|8',
      '|-start|p1a: Cradily|Dynamax|',
      '|-heal|p1a: Cradily|582/582|[silent]',
    )
    expect(stepsAt(scene, NEXT + 2)).toEqual([
      { op: 'flushTextBox' },
      printWait('med'),
      'Time to Dynamax!',
      { op: 'dynamax', side: 'near' },
    ])
    expect(scene.fallbacks).toEqual([])
    expect(stepsAt(scene, NEXT + 3)).toEqual([
      { op: 'maxHp', side: 'near', slot: 1, maxHp: 582, hp: 582 },
      { op: 'hp', side: 'near', hp: 582 },
    ])
  })

  // The game's line names no Pokémon, so the far side says the same (D3).
  it('says the same line on the far side and grows the far Pokémon', () => {
    const scene = gen8SceneOf(APPLETUN, '|turn|3', '|-start|p2a: Appletun|Dynamax|')
    expect(stepsAt(scene, NEXT + 2)).toEqual([
      { op: 'flushTextBox' },
      printWait('med'),
      'Time to Dynamax!',
      { op: 'dynamax', side: 'far' },
    ])
    expect(scene.fallbacks).toEqual([])
  })

  // `jumpifcangigantamax` takes STRINGID_TIMETOGIGANTAMAX (#135, D5); the growth plays on the
  // usual sprite and the Gigantamax form stays a gap (#136, D8).
  it('says "Time to Gigantamax!" for a Gigantamax and grows it, with its form as a gap', () => {
    const scene = gen8SceneOf(APPLETUN, '|turn|3', '|-start|p2a: Appletun|Dynamax|Gmax')
    expect(stepsAt(scene, NEXT + 2)).toEqual([
      { op: 'flushTextBox' },
      printWait('med'),
      'Time to Gigantamax!',
      { op: 'dynamax', side: 'far' },
    ])
    expect(scene.fallbacks).toEqual([{ line: NEXT + 2, ...mechanicGap('Gigantamax', 'start') }])
  })
})

describe('a Dynamax that ends (#135, #136)', () => {
  // `HandleEndTurnDynamax` runs `BattleScript_DynamaxEnds`: flushtextbox, the form change, no line.
  it('empties the text box after the upkeep and plays the end with no line', () => {
    const scene = gen8SceneOf(
      CRADILY,
      '|turn|10',
      '|upkeep',
      '|-end|p1a: Cradily|Dynamax',
      '|-heal|p1a: Cradily|97/291|[silent]',
      '|turn|11',
    )
    expect(stepsAt(scene, NEXT + 3)).toEqual([
      { op: 'flushTextBox' },
      { op: 'dynamaxEnd', side: 'near' },
    ])
    expect(scene.fallbacks).toEqual([])
  })

  // `BattleScript_ActionSwitch` says "come back!", then `BattleScript_DoSwitchOut` runs
  // `undodynamax` before `returnatktoball`; the log writes the end before the switch (D4).
  it('ends after "come back!" and before the return on a switch of its side', () => {
    const scene = gen8SceneOf(
      APPLETUN,
      '|turn|6',
      '|-end|p2a: Appletun|Dynamax',
      '|-heal|p2a: Appletun|300/300|[silent]',
      TOXAPEX,
    )
    const plain = gen8SceneOf(APPLETUN, '|turn|6', TOXAPEX)
    const [comeBack, withdraw, ...sendOut] = stepsAt(plain, NEXT + 2)
    expect(placed(scene).slice(1)).toEqual([
      [NEXT + 3, { op: 'hp', side: 'far', hp: 300 }],
      [NEXT + 4, comeBack],
      ...endsOn('far').map((step) => [NEXT + 2, step]),
      [NEXT + 4, withdraw],
      ...sendOut.map((step) => [NEXT + 4, step]),
    ])
    expect(scene.fallbacks).toEqual([])
  })

  // `BattleScript_FaintBattler` runs `undodynamax BS_FAINTED` before `playfaintcry`; the log
  // writes no end for a faint (D4).
  it('ends before the faint of a Pokémon still Dynamaxed', () => {
    const scene = gen8SceneOf(
      CRADILY,
      '|turn|8',
      '|-start|p1a: Cradily|Dynamax|',
      '|faint|p1a: Cradily',
    )
    expect(stepsAt(scene, NEXT + 3)).toEqual([
      ...endsOn('near'),
      { op: 'faint', side: 'near' },
      'Cradily fainted!',
    ])
  })

  it('plays no end at the faint of a Pokémon whose Dynamax ended before', () => {
    const scene = gen8SceneOf(
      CRADILY,
      '|turn|8',
      '|-start|p1a: Cradily|Dynamax|',
      '|-end|p1a: Cradily|Dynamax',
      '|faint|p1a: Cradily',
    )
    expect(stepsAt(scene, NEXT + 4)).toEqual([{ op: 'faint', side: 'near' }, 'Cradily fainted!'])
  })

  it('plays no end at the faint of a Pokémon that came back after its Dynamax ended', () => {
    const scene = gen8SceneOf(
      APPLETUN,
      '|turn|3',
      '|-start|p2a: Appletun|Dynamax|',
      '|-end|p2a: Appletun|Dynamax',
      TOXAPEX,
      APPLETUN,
      '|faint|p2a: Appletun',
    )
    expect(stepsAt(scene, NEXT + 6)).toEqual([
      { op: 'faint', side: 'far' },
      'The opposing Appletun fainted!',
    ])
  })
})
