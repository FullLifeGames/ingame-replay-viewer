// What a battle script runs between a pop-up and the next thing it shows (#228), written as PAUSE
// none right behind the pop-up: ABILITY ends two frames before the script's next command, one more
// for each command the script runs first, and ITEM_POP_UP ends one frame before it.
import { describe, expect, it } from 'vitest'

import { gen7ScriptOf, gen9ScriptOf, NEXT } from '../../script/testing'
import type { Instruction } from '../stream/instructions'
import { pause, plain, popUp, withoutAvatars } from '../testing'
import { translate } from './index'

type Step = ReturnType<typeof plain>

/** The steps of the lines after the leads, with the frames of their pop-ups. */
const steps = (scriptOf: typeof gen9ScriptOf, lines: string[]): Step[] =>
  translate(withoutAvatars(scriptOf(...lines)))
    .instructions.filter(({ line, instruction }) => line > NEXT && instruction.op !== 'end')
    .map(({ instruction }) => plain(instruction))

const opOf = (step: Step) => (typeof step === 'string' ? 'print' : step.op)

/** The PAUSEs none and the op behind them, right after the pop-up of `name`. */
function tailOf(played: Step[], name: string): Step[] {
  const { ability } = popUp('near', name, true)
  const from =
    1 +
    played.findIndex(
      (step) =>
        typeof step !== 'string' && step.op === 'ability' && step.show && step.ability === ability,
    )
  let end = from
  while (isNone(played[end])) end += 1
  return played.slice(from, end + 1)
}

const isNone = (step: Step | undefined) =>
  typeof step === 'object' && step.op === 'pause' && step.wait === 'none'

/** The leads of the PAUSEs of `tail`, and the op behind them. */
const shape = (tail: Step[]) => [
  ...tail.slice(0, -1).map((step) => (step as Extract<Instruction, { op: 'pause' }>).lead),
  ...tail.slice(-1).map((step) => opOf(step)),
]

const TURN = '|turn|1'
const stepsOf = (...lines: string[]) => steps(gen9ScriptOf, [TURN, ...lines])
const ofNine = (name: string, ...lines: string[]) => shape(tailOf(stepsOf(...lines), name))

const PRESSURE = '|-ability|p1a: Dugtrio|Pressure'

describe('the frames after an ability pop-up', () => {
  it('makes a line wait three', () => {
    expect(ofNine('Pressure', PRESSURE)).toEqual([2, 'print'])
  })

  // `goto BattleScript_DoesntAffectTargetAtkString` runs before its pause.
  it('counts the jump to the pause behind the pop-up of an immunity to a status', () => {
    const lines = [
      '|move|p1a: Dugtrio|Thunder Wave|p2a: Tyranitar',
      '|-immune|p2a: Tyranitar|[from] ability: Limber',
    ]
    expect(ofNine('Limber', ...lines)).toEqual([3, 'pause'])
  })

  it('counts the WEATHER and PRINT_WAIT that run before the line of a weather', () => {
    const lines = ['|-weather|RainDance|[from] ability: Drizzle|[of] p1a: Dugtrio']
    expect(ofNine('Drizzle', ...lines)).toEqual([1, 'weather'])
  })

  it('counts no command before the stat change of Intimidate', () => {
    const lines = ['|-ability|p1a: Dugtrio|Intimidate|boost', '|-unboost|p2a: Tyranitar|atk|1']
    expect(ofNine('Intimidate', ...lines)).toEqual([2, 'stat'])
  })

  it('counts trystatchanges before the pause of an ability that keeps the stat', () => {
    const lines = [
      '|-ability|p1a: Dugtrio|Intimidate|boost',
      '|-fail|p2a: Tyranitar|unboost|[from] ability: Clear Body|[of] p2a: Tyranitar',
    ]
    const tail = tailOf(stepsOf(...lines), 'Intimidate')
    expect(tail).toEqual([pause('none', 3), pause('short', 1)])
  })

  it('makes the bar of a drain wait three', () => {
    const lines = ['|-heal|p2a: Tyranitar|100/100|[from] ability: Water Absorb|[of] p1a: Dugtrio']
    expect(ofNine('Water Absorb', '|-damage|p2a: Tyranitar|50/100', ...lines)).toEqual([2, 'hp'])
  })

  it('makes a form change wait three', () => {
    const lines = ['|-formechange|p1a: Dugtrio|Aegislash-Blade||[from] ability: Stance Change']
    expect(ofNine('Stance Change', ...lines).at(0)).toBe(2)
  })

  it('counts the setbyte that Frisk runs before its line, and the ITEM op', () => {
    const lines = ['|-item|p2a: Tyranitar|Leftovers|[from] ability: Frisk|[of] p1a: Dugtrio']
    expect(ofNine('Frisk', ...lines)).toEqual([2, 'item'])
  })
})

describe('the frames after a pop-up that a primal weather answers', () => {
  const GROUDON = '|switch|p1a: Groudon|Groudon-Primal|100/100'
  const refused = (weather: string, holder: string, by: string) => [
    GROUDON,
    `|-weather|${weather}|[from] ability: ${holder}|[of] p1a: Groudon`,
    `|-ability|p2a: Tyranitar|${by}|[from] ${holder.toLowerCase().replace(' ', '')}|[fail]`,
  ]

  it.each([
    ['the sun', 'DesolateLand', 'Desolate Land', [3, 'pause']],
    ['the rain', 'PrimordialSea', 'Primordial Sea', [3, 0, 'pause']],
    ['the winds', 'DeltaStream', 'Delta Stream', [3, 1, 'pause']],
  ])('counts the jumps of %s', (_, weather, holder, tail) => {
    const played = steps(gen7ScriptOf, [TURN, ...refused(weather, holder, 'Drought')])
    const at = played.findLastIndex(
      (step) => typeof step !== 'string' && step.op === 'ability' && step.show,
    )
    expect(shape(played.slice(at + 1, at + 1 + tail.length))).toEqual(tail)
  })
})

describe('the frames after an item pop-up', () => {
  const flushes = (...lines: string[]) => {
    const played = stepsOf(...lines)
    const at = played.findIndex((step) => typeof step !== 'string' && step.op === 'itemPopUp')
    return played.slice(at + 1, at + 3)
  }

  it('makes what follows wait one, after a Gem too', () => {
    const gem = [
      '|move|p1a: Dugtrio|Ember|p2a: Tyranitar',
      '|-enditem|p1a: Dugtrio|Fire Gem|[from] gem|[move] Ember',
      '|-damage|p2a: Tyranitar|90/100',
    ]
    expect(flushes(...gem)[0]).toEqual(pause('none', 0))
    expect(flushes('|-heal|p1a: Dugtrio|90/100|[from] item: Leftovers')[0]).toEqual(
      pause('none', 0),
    )
  })
})
