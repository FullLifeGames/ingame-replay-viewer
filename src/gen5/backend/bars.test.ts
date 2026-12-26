import { describe, expect, it } from 'vitest'

import { DOUBLES_NEXT, doublesScriptOf } from '../../script/testing.ts'
import type { BattleScript } from '../../script/events.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_BAR_LINES } from './bar-lines.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, constant, effectScript, FIRST } from './effect-testing.ts'
import { gone, said, singlePlayed, used } from './hit-item-testing.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40, against Tyranitar, mon ID 10; in a
// double, Dugtrio and Skarmory (41) against Tyranitar and Zapdos (11).
const DUGTRIO = 40
const SKARMORY = 41
const TYRANITAR = 10
const ZAPDOS = 11
const TORMENT = constant('CONDITION_TORMENT')
const DISABLE = constant('CONDITION_DISABLE')
const HEAL_BLOCK = constant('CONDITION_HEAL_BLOCK')
const TAUNT = constant('CONDITION_TAUNT')
const ENCORE = constant('CONDITION_ENCORE')
const { torment, disable, healBlock, imprison } = NUMBERS.effects.moveConditions

const line = (name: keyof typeof GEN5_BAR_LINES, ...args: number[]) =>
  said(GEN5_BAR_LINES[name], ...args)
const conditionLine = (name: 'tauntWoreOff' | 'encoreEnded', monId: number) =>
  said(GEN5_EFFECT_LINES[name], monId)
const set = (monId: number, condition: number, value: number): ServerCommand =>
  cmd('SC_OP_SET_CONDITION', monId, condition, value)
const cure = (monId: number, condition: number): ServerCommand =>
  cmd('SC_OP_CURE_MOVE_CONDITION', monId, condition)

/** The commands of log line `at` after `from` in `script`. */
function writtenFrom(script: BattleScript, from: number, at: number): ServerCommand[] {
  const { actions } = writeScript(script, NUMBERS)
  return actions.flat().flatMap((event) => (event.line === from + at ? event.commands : []))
}

/** The commands of line `at` after `|turn|1` of a single, and of a double. */
const single = (at: number, ...lines: string[]) => writtenFrom(effectScript(...lines), FIRST, at)
const double = (at: number, ...lines: string[]) =>
  writtenFrom(doublesScriptOf('|turn|1', ...lines), DOUBLES_NEXT + 1, at)

const TURN = ['|upkeep', '|turn|2']
const DUG = 'p1a: Dugtrio'
const TTAR = 'p2a: Tyranitar'
const EQ = gen5Move('Earthquake')

// Scene: Tyranitar torments Dugtrio.
describe('Torment as it starts and ends', () => {
  const start = [`|move|${TTAR}|Torment|${DUG}`, `|-start|${DUG}|Torment`]

  it('Torment: the condition, then its line', () => {
    expect(single(1, ...start)).toEqual([
      set(DUGTRIO, TORMENT, torment),
      line('tormented', DUGTRIO),
    ])
  })

  it('cures it as it ends and says so', () => {
    expect(single(2, ...start, `|-end|${DUG}|Torment`)).toEqual([
      cure(DUGTRIO, TORMENT),
      line('tormentEnded', DUGTRIO),
    ])
  })

  it('writes nothing for a silent end', () => {
    expect(single(2, ...start, `|-end|${DUG}|Torment|[silent]`)).toEqual([])
  })
})

// Scene: Tyranitar disables Dugtrio's Earthquake. The handler gives a turn more where the target
// has used its move this turn (AddTurnCondition with GetTurnFlag).
describe('Disable as it starts', () => {
  const value = disable.base + disable.perMove * EQ
  const start = `|-start|${DUG}|Disable|Earthquake`

  it('Disable holds the named move, a turn longer on a target that acted', () => {
    const lines = [`|move|${DUG}|Earthquake|${TTAR}`, `|move|${TTAR}|Disable|${DUG}`, start]
    expect(single(2, ...lines)).toEqual([
      set(DUGTRIO, DISABLE, value + disable.acted),
      line('disabled', DUGTRIO, EQ),
    ])
  })

  it('Disable on a target that has yet to move', () => {
    const lines = [`|move|${TTAR}|Disable|${DUG}`, start]
    expect(single(1, ...lines)).toEqual([
      set(DUGTRIO, DISABLE, value),
      line('disabled', DUGTRIO, EQ),
    ])
  })

  // The server marks a turn as taken after the action, so the attacker that Cursed Body meets
  // inside its own counts as not acted.
  it('Cursed Body disables inside its pop-up, for an attacker that has not ended its action', () => {
    const lines = [
      `|move|${DUG}|Earthquake|${TTAR}`,
      `|-damage|${TTAR}|80/100`,
      `${start}|[from] ability: Cursed Body|[of] ${TTAR}`,
    ]
    expect(single(2, ...lines)).toEqual([
      cmd('SC_ABILITY_POPUP_IN', TYRANITAR),
      set(DUGTRIO, DISABLE, value),
      line('disabled', DUGTRIO, EQ),
      cmd('SC_ABILITY_POPUP_OUT', TYRANITAR),
    ])
  })
})

// Scene: Tyranitar blocks both of Alice's Pokémon from healing.
describe('Heal Block', () => {
  it('Heal Block reaches both foes, each with its line', () => {
    const lines = [
      `|move|${TTAR}|Heal Block|${DUG}|[spread] p1a,p1b`,
      `|-start|${DUG}|move: Heal Block`,
      '|-start|p1b: Skarmory|move: Heal Block',
    ]
    expect([double(1, ...lines), double(2, ...lines)]).toEqual([
      [set(DUGTRIO, HEAL_BLOCK, healBlock), line('healBlocked', DUGTRIO)],
      [set(SKARMORY, HEAL_BLOCK, healBlock), line('healBlocked', SKARMORY)],
    ])
  })
})

// Scene: Tyranitar seals with Imprison, and Zapdos joins it. The field effect hangs on its users.
describe('Imprison', () => {
  const sealBy = (who: string) => [`|move|${who}|Imprison|${who}`, `|-start|${who}|move: Imprison`]
  const add = (monId: number) =>
    cmd('SC_OP_ADD_FIELD_EFFECT', imprison.effect, imprison.base + imprison.perMon * monId)
  const join = (monId: number) => cmd('SC_OP_ADD_FIELD_EFFECT_DEPEND_MON', imprison.effect, monId)
  const out = (monId: number) => cmd('SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON', monId)
  const zap = 'p2b: Zapdos'
  const both = [...sealBy(TTAR), ...sealBy(zap)]

  it('Imprison seals with its user; a second user joins it', () => {
    expect([double(1, ...both), double(3, ...both)]).toEqual([
      [add(TYRANITAR), line('sealed', TYRANITAR)],
      [join(ZAPDOS), line('sealed', ZAPDOS)],
    ])
  })

  it('seals anew once the only user left', () => {
    const lines = [...sealBy(TTAR), '|switch|p2a: Politoed|Politoed, M|100/100', ...sealBy(zap)]
    expect(double(4, ...lines)).toEqual([add(ZAPDOS), line('sealed', ZAPDOS)])
  })

  it.each([
    ['switches out', '|switch|p2a: Politoed|Politoed, M|100/100'],
    ['is dragged out', '|drag|p2a: Politoed|Politoed, M|100/100'],
    ['faints', '|faint|p2a: Tyranitar'],
  ])('Imprison ends as its user %s', (_, gone) => {
    const lines = [...sealBy(TTAR), '|turn|2', gone]
    expect(single(3, ...lines)).toContainEqual(out(TYRANITAR))
  })

  it('clears the one user that leaves and stays while the second stands', () => {
    const lines = [...both, '|switch|p2a: Politoed|Politoed, M|100/100', ...sealBy('p2a: Politoed')]
    const politoed = 12
    expect(double(4, ...lines)).toContainEqual(out(TYRANITAR))
    expect(double(4, ...lines)).not.toContainEqual(out(ZAPDOS))
    expect(double(6, ...lines)).toEqual([join(politoed), line('sealed', politoed)])
  })

  // Scene: Zoroark seals under Tyranitar's name, its disguise ends, and it leaves. The game holds
  // Tyranitar in place all along.
  it.each([
    ['switches out', '|switch|p2a: Politoed|Politoed, M|100/100'],
    ['faints', '|faint|p2a: Zoroark'],
  ])('ends as a user whose disguise ended %s', (_, leaves) => {
    const over = ['|replace|p2a: Zoroark|Zoroark, M', '|-end|p2a: Zoroark|Illusion', '|turn|2']
    const lines = [...sealBy(TTAR), ...over, leaves]
    expect(single(lines.length - 1, ...lines)).toContainEqual(out(TYRANITAR))
  })

  // Scene: the client's copy of a target may hold other moves than Showdown's, so the seal goes.
  it('ends as its user transforms, and holds for no user that did', () => {
    const copy = `|-transform|${TTAR}|${DUG}`
    expect(single(2, ...sealBy(TTAR), copy).at(-1)).toEqual(out(TYRANITAR))
    expect(single(2, copy, ...sealBy(TTAR))).toEqual([
      add(TYRANITAR),
      line('sealed', TYRANITAR),
      out(TYRANITAR),
    ])
  })

  it('sends no clear for a Pokémon that sealed nothing', () => {
    const lines = [...sealBy(zap), '|switch|p2a: Politoed|Politoed, M|100/100']
    expect(double(2, ...lines)).not.toContainEqual(out(TYRANITAR))
  })
})

// Scene: a Disable and a Heal Block run out. The client's turn check counts them down, so an end at
// the turn's end takes no cure, and one before it does.
describe('the counts of Disable and Heal Block', () => {
  const checks = (count: number) =>
    Array.from({ length: count }, (_, at) => ['|upkeep', `|turn|${String(at + 2)}`]).flat()

  it.each([
    ['Disable|Earthquake', 'Disable', 'disableEnded'],
    ['move: Heal Block', 'move: Heal Block', 'healBlockEnded'],
  ] as const)('%s: the turn check ends it with one line and no second cure', (start, end, name) => {
    const over = ['|', `|-end|${DUG}|${end}`, '|upkeep']
    const lines = [`|-start|${DUG}|${start}`, ...checks(5), ...over]
    expect(single(2 + 5 * 2, ...lines)).toEqual([
      expect.objectContaining({ command: 'SC_HIDE_MSG_WINDOW' }),
      line(name, DUGTRIO),
    ])
  })

  it.each([
    ['Disable|Earthquake', 'Disable', 'disableEnded', DISABLE],
    ['move: Heal Block', 'move: Heal Block', 'healBlockEnded', HEAL_BLOCK],
  ] as const)('%s: an end before its count runs out takes the cure', (start, end, name, held) => {
    const lines = [`|-start|${DUG}|${start}`, ...TURN, `|-end|${DUG}|${end}`]
    expect(single(3, ...lines)).toEqual([
      expect.objectContaining({ command: 'SC_HIDE_MSG_WINDOW' }),
      cure(DUGTRIO, held),
      line(name, DUGTRIO),
    ])
  })
})

// Scene: Dugtrio passes its Heal Block on (Condition_IsPassedByBatonPass), whose turns the client
// goes on counting for Skarmory.
it('Baton Pass hands the count of Heal Block on', () => {
  const lines = [
    `|-start|${DUG}|move: Heal Block`,
    `|move|${DUG}|Baton Pass|${DUG}`,
    '|switch|p1a: Skarmory|Skarmory, M|100/100|[from] Baton Pass',
    '|upkeep',
    '|turn|2',
  ]
  const check = expect.objectContaining({ command: 'SC_OP_CONDITION_TURN_CHECK' }) as unknown
  expect(single(4, ...lines)).toContainEqual(check)
  expect(single(4, ...lines.slice(1))).not.toContainEqual(check)
})

// Scene: Dugtrio holds a Mental Herb. HandlerMentalHerbUse cures the condition, says so, and the
// herb is gone.
describe('a Mental Herb', () => {
  const herb = `|-enditem|${DUG}|Mental Herb`

  it.each([
    ['Torment', 'Torment', 'tormentEnded', TORMENT],
    ['Disable|Earthquake', 'Disable', 'disableEnded', DISABLE],
    ['move: Heal Block', 'move: Heal Block', 'healBlockEnded', HEAL_BLOCK],
  ] as const)('Mental Herb ends %s at once: use, cure, line', (start, end, name, held) => {
    const lines = [`|-start|${DUG}|${start}`, herb, `|-end|${DUG}|${end}`]
    expect(single(1, ...lines)).toEqual([used(DUGTRIO)])
    expect(single(2, ...lines)).toEqual([
      cure(DUGTRIO, held),
      line(name, DUGTRIO),
      ...gone(DUGTRIO, 'Mental Herb'),
    ])
  })

  // Encore's and Taunt's lines stand with the other conditions' (conditions.ts). Their starts
  // follow a move, as the log has them.
  it.each([
    ['Taunt', 'move: Taunt', 'tauntWoreOff', TAUNT],
    ['Encore', 'Encore', 'encoreEnded', ENCORE],
  ] as const)('Mental Herb ends %s at once: use, cure, line', (move, effect, name, held) => {
    const lines = [
      `|move|${DUG}|Earthquake|${TTAR}`,
      `|move|${TTAR}|${move}|${DUG}`,
      `|-start|${DUG}|${effect}`,
      herb,
      `|-end|${DUG}|${effect}`,
    ]
    expect(single(3, ...lines)).toEqual([used(DUGTRIO)])
    expect(single(4, ...lines)).toEqual([
      cure(DUGTRIO, held),
      conditionLine(name, DUGTRIO),
      ...gone(DUGTRIO, 'Mental Herb'),
    ])
  })
})

// Scene: Dugtrio bides. Its turn's action is the wait or the release, which the log writes by no
// move line, and a Disable or an Encore that lands after it counts a turn more.
describe('a turn spent on Bide', () => {
  const BIDE = gen5Move('Bide')
  const begun = [`|move|${DUG}|Bide|${DUG}`, `|-start|${DUG}|move: Bide`, ...TURN]
  const released = [`|-end|${DUG}|move: Bide`, `|-damage|${TTAR}|80/100`]
  const after = (action: readonly string[]) => [
    ...begun,
    ...action,
    `|move|${TTAR}|Disable|${DUG}`,
    `|-start|${DUG}|Disable|Bide`,
  ]

  it.each([
    ['waits', [`|-activate|${DUG}|move: Bide`], disable.acted],
    ['releases', released, disable.acted],
    ['has its Bide dropped without a word', [`|-end|${DUG}|move: Bide|[silent]`], 0],
  ])('counts for Disable where Dugtrio %s', (_, action, longer) => {
    const lines = after(action)
    const value = disable.base + longer + disable.perMove * BIDE
    expect(single(lines.length - 1, ...lines)).toContainEqual(set(DUGTRIO, DISABLE, value))
  })

  it.each([
    ['waits', [`|-activate|${DUG}|move: Bide`]],
    ['releases', released],
  ])('counts for Encore where Dugtrio %s', (_, action) => {
    const lines = [...begun, ...action, `|move|${TTAR}|Encore|${DUG}`, `|-start|${DUG}|Encore`]
    const { encore } = NUMBERS.effects.moveConditions
    const value = encore.base + encore.acted + encore.perMove * BIDE
    expect(single(lines.length - 1, ...lines)).toContainEqual(set(DUGTRIO, ENCORE, value))
  })
})

// Scene: Dugtrio picks a move that one of the bars stops, in the turn the bar landed.
describe('a move barred in the turn', () => {
  it.each([
    ['Disable', 'disableStops'],
    ['move: Heal Block', 'healBlockStops'],
    ['move: Imprison', 'sealedStops'],
    ['move: Gravity', 'gravityStops'],
  ] as const)('a move barred by %s says why', (reason, name) => {
    const lines = [`|cant|${DUG}|${reason}|Earthquake`]
    expect(single(0, ...lines)).toEqual([line(name, DUGTRIO, EQ)])
    expect(singlePlayed(lines).unplayed).toEqual([])
  })

  it('has no line where the log names no move', () => {
    expect(singlePlayed([`|cant|${DUG}|move: Imprison`]).unplayed).toEqual([0])
  })
})
