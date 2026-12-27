// A Dynamax's start and end as the pinned game plays them (#135, plan D3 to D5, D10; #136, D4 and
// D8), on Gen 8 logs. `BattleScript_DynamaxBegins` empties the text box and says "Time to Dynamax!"
// (or "Time to Gigantamax!"), with no Pokémon named, since the pinned config leaves
// B_SHOW_DYNAMAX_MESSAGE FALSE, and then grows the Pokémon: DYNAMAX. `BattleScript_DynamaxEnds` and
// `_Ret` empty it, say nothing and play the form change: DYNAMAX_END. On a switch and at a faint
// the game ends the Dynamax where the log does not: after "come back!" and before the faint.
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { mechanicGap } from '../fallbacks'
import { speciesOf } from '../tables/lookup'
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
const GENGAR = '|switch|p2a: Gengar|Gengar, L78, F|100/100'
const OWN_GENGAR = '|switch|p1a: Gengar|Gengar, L78, F|261/261'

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

  // A plain Dynamax grows the Pokémon as it is.
  it('changes no form for a Dynamax that is no Gigantamax', () => {
    const scene = gen8SceneOf(
      GENGAR,
      '|turn|3',
      '|-start|p2a: Gengar|Dynamax|',
      '|faint|p2a: Gengar',
    )
    expect(scene.steps).not.toContainEqual(expect.objectContaining({ op: 'formChange' }))
  })
})

/** FORM_CHANGE that draws nothing, as a Gigantamax's form takes and leaves (#259). */
const formOn = (side: 'near' | 'far', name: string) => ({
  op: 'formChange',
  side,
  species: speciesOf(name).number,
  look: 'none',
  lasting: false,
})

describe('a Gigantamax (#259)', () => {
  // `jumpifcangigantamax` takes STRINGID_TIMETOGIGANTAMAX (#135, D5); DYNAMAX then loads the sprite
  // of the form that the battler has.
  it.each([
    ['near', 'p1a', OWN_GENGAR],
    ['far', 'p2a', GENGAR],
  ] as const)('takes its form before the maximum and the growth, %s', (side, at, entry) => {
    const scene = gen8SceneOf(entry, '|turn|3', `|-start|${at}: Gengar|Dynamax|Gmax`)
    expect(stepsAt(scene, NEXT + 2)).toEqual([
      { op: 'flushTextBox' },
      printWait('med'),
      'Time to Gigantamax!',
      formOn(side, 'Gengar-Gmax'),
      { op: 'dynamax', side },
    ])
    expect(scene.fallbacks).toEqual([])
  })

  it('takes its form ahead of the new maximum of a near Pokémon', () => {
    const scene = gen8SceneOf(
      OWN_GENGAR,
      '|turn|3',
      '|-start|p1a: Gengar|Dynamax|Gmax',
      '|-heal|p1a: Gengar|522/522|[silent]',
    )
    expect(
      stepsAt(scene, NEXT + 2).map((step) => (typeof step === 'string' ? step : step.op)),
    ).toEqual(['flushTextBox', 'printWait', 'Time to Gigantamax!', 'formChange', 'dynamax'])
    expect(stepsAt(scene, NEXT + 3)).toContainEqual(
      expect.objectContaining({ op: 'maxHp', maxHp: 522 }),
    )
  })

  it.each([
    ['near', 'p1a', OWN_GENGAR],
    ['far', 'p2a', GENGAR],
  ] as const)(
    'goes back to its own form at the end after the third turn, %s',
    (side, at, entry) => {
      const scene = gen8SceneOf(
        entry,
        '|turn|3',
        `|-start|${at}: Gengar|Dynamax|Gmax`,
        '|turn|6',
        `|-end|${at}: Gengar|Dynamax`,
      )
      expect(stepsAt(scene, NEXT + 4)).toEqual([
        { op: 'flushTextBox' },
        formOn(side, 'Gengar'),
        { op: 'dynamaxEnd', side },
      ])
    },
  )

  it('goes back to its own form after "come back!" and before the return', () => {
    const scene = gen8SceneOf(
      GENGAR,
      '|turn|3',
      '|-start|p2a: Gengar|Dynamax|Gmax',
      '|turn|4',
      '|-end|p2a: Gengar|Dynamax',
      TOXAPEX,
    )
    const ops = scene.steps.filter((step) => typeof step !== 'string')
    const end = ops.findIndex(({ op }) => op === 'dynamaxEnd')
    expect(ops.slice(end - 1, end + 3)).toEqual([
      formOn('far', 'Gengar'),
      { op: 'dynamaxEnd', side: 'far' },
      { op: 'pause', wait: 'short', lead: 0 },
      expect.objectContaining({ op: 'withdraw' }),
    ])
  })

  it('goes back to its own form before its faint', () => {
    const scene = gen8SceneOf(
      GENGAR,
      '|turn|3',
      '|-start|p2a: Gengar|Dynamax|Gmax',
      '|faint|p2a: Gengar',
    )
    expect(stepsAt(scene, NEXT + 3).slice(0, 4)).toEqual([
      { op: 'flushTextBox' },
      formOn('far', 'Gengar'),
      { op: 'dynamaxEnd', side: 'far' },
      { op: 'pause', wait: 'short', lead: 0 },
    ])
  })

  it('takes the form of its species for a cosmetic forme', () => {
    const scene = gen8SceneOf(
      '|switch|p2a: Alcremie|Alcremie-Ruby-Cream, L84, F|100/100',
      '|turn|3',
      '|-start|p2a: Alcremie|Dynamax|Gmax',
    )
    expect(scene.steps).toContainEqual(formOn('far', 'Alcremie-Gmax'))
  })

  // The expansion names Toxtricity's usual form in its Gigantamax's constant, and @pkmn does not.
  it('takes the Gigantamax form of the usual Toxtricity', () => {
    const scene = gen8SceneOf(
      '|switch|p2a: Toxtricity|Toxtricity, L76, M|100/100',
      '|turn|3',
      '|-start|p2a: Toxtricity|Dynamax|Gmax',
    )
    expect(scene.steps).toContainEqual(formOn('far', 'Toxtricity-Gmax'))
    expect(scene.fallbacks).toEqual([])
  })

  // Showdown's server refuses such a flag; a custom game can send it.
  it('keeps its picture, and is listed, where a species has no Gigantamax form', () => {
    const scene = gen8SceneOf(CRADILY, '|turn|3', '|-start|p1a: Cradily|Dynamax|Gmax')
    expect(scene.steps).not.toContainEqual(expect.objectContaining({ op: 'formChange' }))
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
