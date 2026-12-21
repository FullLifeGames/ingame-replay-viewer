import type { StatusName } from '@pkmn/data'
import { describe, expect, it } from 'vitest'

import { DOUBLES_NEXT, doublesScriptOf, gen5ScriptOf, NEXT } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { GEN5_STATUS } from './effect-names.ts'
import { cmd, constant, effectWritesBy, FAR, NEAR, numberOf, writtenAt } from './effect-testing.ts'
import { effectCommands } from './effects.ts'
import { type Gen5Line, GEN5_LINES, lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { gen5Item } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40, at position 0 against Tyranitar, mon
// ID 10, at position 1. Line 0 is the first line after `|turn|1`. The orders are those of
// Showdown's logs; the abilities stand on the two Pokémon whatever they hold in a real battle.
const DUGTRIO = { monId: NEAR.firstMonId, pos: NEAR.pos }
const TYRANITAR = { monId: FAR.firstMonId, pos: FAR.pos }
const { addEffects, conditionValues, badlyPoisonedGauge } = NUMBERS.effects

const said = (line: Gen5Line, ...args: number[]): ServerCommand => ({
  command: line.bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD',
  message: lineId(NUMBERS.text, line),
  args,
})
const popIn = ({ monId }: { monId: number }) => cmd('SC_ABILITY_POPUP_IN', monId)
const popOut = ({ monId }: { monId: number }) => cmd('SC_ABILITY_POPUP_OUT', monId)

const VALUES: Readonly<Partial<Record<StatusName, number>>> = {
  slp: conditionValues.sleep,
  tox: conditionValues.badlyPoisoned,
}
const ADDED: Readonly<Partial<Record<StatusName, Gen5Line>>> = {
  brn: LINES.burned,
  par: LINES.paralyzed,
  slp: LINES.fellAsleep,
  psn: LINES.poisoned,
  tox: LINES.badlyPoisoned,
}

/** ServerControl_AddCondition on `who`: the condition, its icon, its effect and the line. */
function added(
  who: { monId: number; pos: number },
  status: StatusName,
  line = ADDED[status] ?? LINES.frozen,
): ServerCommand[] {
  const name = GEN5_STATUS[status].condition
  const value = VALUES[status] ?? conditionValues.permanent
  return [
    cmd('SC_OP_SET_CONDITION', who.monId, constant(name), value),
    cmd('SC_SET_GAUGE_STATUS', who.monId, status === 'tox' ? badlyPoisonedGauge : constant(name)),
    cmd('SC_EFFECT_BY_POS', who.pos, numberOf(addEffects, name)),
    said(line, who.monId),
  ]
}

/** What the backend writes for each of `lines`, by line. */
function played(...lines: string[]) {
  const writes = effectWritesBy(effectCommands, ...lines)
  return (at: number) => writtenAt(writes, at)
}

const CONTACT = ['|move|p1a: Dugtrio|Return|p2a: Tyranitar', '|-damage|p2a: Tyranitar|60/100']
const STATIC = '|-status|p1a: Dugtrio|par|[from] ability: Static|[of] p2a: Tyranitar'

// Scene: Dugtrio's Return touches Tyranitar, whose ability answers. CommonContactStatusAbility
// hands the status to BattleHandler_AddCondition with its pop-up.
describe('a status by the ability of the Pokémon that was touched', () => {
  it.each([
    ['Static', 'par'],
    ['Flame Body', 'brn'],
    ['Poison Point', 'psn'],
    ['Effect Spore', 'slp'],
  ] as const)(
    'plays %s with the pop-up around the condition, icon, effect and line',
    (name, status) => {
      const line = `|-status|p1a: Dugtrio|${status}|[from] ability: ${name}|[of] p2a: Tyranitar`
      expect(played(...CONTACT, line)(2)).toEqual([
        popIn(TYRANITAR),
        ...added(DUGTRIO, status),
        popOut(TYRANITAR),
      ])
    },
  )

  // ServerControl_CheckItemReaction runs before the pop-up goes out.
  it('keeps the pop-up open until the Lum Berry that cures it is used up', () => {
    const at = played(
      ...CONTACT,
      STATIC,
      '|-enditem|p1a: Dugtrio|Lum Berry|[eat]',
      '|-curestatus|p1a: Dugtrio|par|[msg]',
    )
    const berry = gen5Item('Lum Berry')
    expect(at(2)).toEqual([popIn(TYRANITAR), ...added(DUGTRIO, 'par')])
    expect(at(4)).toEqual([
      cmd('SC_OP_CURE_CONDITION', DUGTRIO.monId),
      cmd('SC_SET_GAUGE_STATUS', DUGTRIO.monId, constant('CONDITION_NONE')),
      said(LINES.itemCuredParalysis, DUGTRIO.monId, berry),
      cmd('SC_OP_SET_ITEM', DUGTRIO.monId, numberOf(NUMBERS.pkm.items, 'ITEM_NONE')),
      cmd('SC_OP_CONSUME_ITEM', DUGTRIO.monId, berry),
      popOut(TYRANITAR),
    ])
  })

  it('closes the pop-up at the status when another Pokémon is cured after it', () => {
    const at = played(
      ...CONTACT,
      STATIC,
      '|-enditem|p2a: Tyranitar|Lum Berry|[eat]',
      '|-curestatus|p2a: Tyranitar|brn|[msg]',
    )
    expect(at(2)?.at(-1)).toEqual(popOut(TYRANITAR))
    expect(at(4)).not.toContainEqual(popOut(TYRANITAR))
  })
})

// Scene: Dugtrio's Return poisons Tyranitar by Poison Touch. HandlerPoisonTouch opens the pop-up
// of the move's user and hands over a line of its own.
describe('Poison Touch', () => {
  it("says its own line in the pop-up of the move's user", () => {
    const line = '|-status|p2a: Tyranitar|psn|[from] ability: Poison Touch|[of] p1a: Dugtrio'
    expect(played(...CONTACT, line)(2)).toEqual([
      popIn(DUGTRIO),
      ...added(TYRANITAR, 'psn', LINES.poisonedIt),
      popOut(DUGTRIO),
    ])
  })
})

const TOXIC = ['|move|p2a: Tyranitar|Toxic|p1a: Dugtrio', '|-status|p1a: Dugtrio|tox']
const SYNCHRONIZE = '|-activate|p1a: Dugtrio|ability: Synchronize'

// Scene: Tyranitar's Toxic poisons Dugtrio, whose Synchronize gives it back. HandlerSynchronize
// runs the pop-up's start, the condition with its value, and the pop-up's end.
describe('Synchronize', () => {
  it("opens at the log's activation and closes after the bad poison it gives back", () => {
    const at = played(...TOXIC, SYNCHRONIZE, '|-status|p2a: Tyranitar|tox')
    expect(at(1)).toEqual(added(DUGTRIO, 'tox'))
    expect(at(2)).toEqual([popIn(DUGTRIO)])
    expect(at(3)).toEqual([...added(TYRANITAR, 'tox'), popOut(DUGTRIO)])
  })

  it("plays Gen 4's one line with its plain poison", () => {
    const line = '|-status|p2a: Tyranitar|psn|[from] ability: Synchronize|[of] p1a: Dugtrio'
    const at = played(...TOXIC, line)
    expect(at(1)).toEqual(added(DUGTRIO, 'tox'))
    expect(at(2)).toEqual([popIn(DUGTRIO), ...added(TYRANITAR, 'psn'), popOut(DUGTRIO)])
  })

  // ServerEvent_ConditionConfirmed runs inside ServerControl_AddCondition, so inside Static's.
  it('plays inside the pop-up of the Static that woke it', () => {
    const at = played(...CONTACT, STATIC, SYNCHRONIZE, '|-status|p2a: Tyranitar|par')
    expect(at(2)).toEqual([popIn(TYRANITAR), ...added(DUGTRIO, 'par')])
    expect(at(3)).toEqual([popIn(DUGTRIO)])
    expect(at(4)).toEqual([...added(TYRANITAR, 'par'), popOut(DUGTRIO), popOut(TYRANITAR)])
  })

  // Each eats its own Lum Berry: the one that got the status back inside Synchronize's pop-up.
  it("closes after the berry of the Pokémon it gave the status to, before its holder's", () => {
    const at = played(
      ...TOXIC,
      SYNCHRONIZE,
      '|-status|p2a: Tyranitar|tox',
      '|-enditem|p2a: Tyranitar|Lum Berry|[eat]',
      '|-curestatus|p2a: Tyranitar|tox|[msg]',
      '|-enditem|p1a: Dugtrio|Lum Berry|[eat]',
      '|-curestatus|p1a: Dugtrio|tox|[msg]',
    )
    expect(at(3)).toEqual(added(TYRANITAR, 'tox'))
    expect(at(5)?.at(-1)).toEqual(popOut(DUGTRIO))
    expect(at(7)).not.toContainEqual(popOut(DUGTRIO))
  })
})

// Scene: the Pokémon that Synchronize answers cannot take the status. HandlerSynchronize asks for
// the failure's line, and AddConditionCheckFailStandard says it inside the pop-up.
describe('a refusal of Synchronize', () => {
  const fails = (...lines: string[]) => played(...TOXIC, SYNCHRONIZE, ...lines)

  it.each([
    ['a type', '|-immune|p2a: Tyranitar', said(GEN5_LINES.doesNotAffect, TYRANITAR.monId)],
    ['its poison', '|-fail|p2a: Tyranitar|psn', said(LINES.alreadyPoisoned, TYRANITAR.monId)],
    ['its bad poison', '|-fail|p2a: Tyranitar|tox', said(LINES.alreadyPoisoned, TYRANITAR.monId)],
    ['its burn', '|-fail|p2a: Tyranitar|brn', said(LINES.alreadyBurned, TYRANITAR.monId)],
    ['its paralysis', '|-fail|p2a: Tyranitar|par', said(LINES.alreadyParalyzed, TYRANITAR.monId)],
    [
      'Safeguard',
      '|-activate|p2a: Tyranitar|move: Safeguard',
      said(LINES.safeguardBlocked, TYRANITAR.monId),
    ],
    // Showdown names Synchronize's holder where the other has another status.
    ['another status', '|-fail|p1a: Dugtrio', said(GEN5_LINES.failed)],
  ])('says the line of %s inside the pop-up', (_, line, command) => {
    const at = fails(line)
    expect(at(2)).toEqual([popIn(DUGTRIO)])
    expect(at(3)).toEqual([command, popOut(DUGTRIO)])
  })

  // Limber opens a pop-up of its own in the game.
  it('closes the pop-up at once before a refusal by an ability, which has no sequence', () => {
    const at = fails('|-immune|p2a: Tyranitar|[from] ability: Limber')
    expect(at(2)).toEqual([popIn(DUGTRIO), popOut(DUGTRIO)])
    expect(at(3)).toBeUndefined()
  })

  it.each(['|-fail|p2a: Tyranitar|par', '|-immune|p2a: Tyranitar', '|-fail|p1a: Dugtrio'])(
    'has no sequence for %s with no Synchronize before it',
    (line) => {
      expect(played(...TOXIC, line)(2)).toBeUndefined()
    },
  )
})

/** The commands of each line after `|turn|1` and the unplayed lines, as the writer gives them. */
function writtenOf(script: ReturnType<typeof gen5ScriptOf>, turn: number) {
  const { actions, fallbacks } = writeScript(script, NUMBERS)
  const all = actions.flat().map(({ line, commands }) => ({ at: line - turn, commands }))
  const unplayed = fallbacks.filter((one) => one.kind === 'unplayed').map(({ line }) => line - turn)
  return { at: (line: number) => all.find((one) => one.at === line)?.commands, all, unplayed }
}

// Scene: Dugtrio's Return knocks Tyranitar out, and its Static answers before it falls:
// ServerControl_DamageListCore runs ServerControl_CheckFainted after the reactions.
describe('a holder that the hit knocks out', () => {
  it('shows its pop-up and the status before its faint', () => {
    const { all, unplayed } = writtenOf(
      gen5ScriptOf(
        '|turn|1',
        '|move|p1a: Dugtrio|Return|p2a: Tyranitar',
        '|-damage|p2a: Tyranitar|0 fnt',
        STATIC,
        '|faint|p2a: Tyranitar',
      ),
      NEXT,
    )
    const names = all.flatMap(({ commands }) => commands.map(({ command }) => command))
    const order = ['SC_ABILITY_POPUP_IN', 'SC_OP_SET_CONDITION', 'SC_ABILITY_POPUP_OUT', 'SC_FAINT']
    expect(names.filter((name) => order.includes(name))).toEqual(order)
    expect(unplayed).toEqual([])
  })
})

// The invented double of replay.fixtures.ts: Alice's Dugtrio, 40, at position 1 and Skarmory, 41,
// at position 2; Bob's Tyranitar, 10, at position 0 and Zapdos, 11, at position 3.
describe('in a double', () => {
  const doubles = (...lines: string[]) =>
    writtenOf(doublesScriptOf('|turn|1', ...lines), DOUBLES_NEXT)
  const [near, ally] = [
    { monId: 40, pos: 1 },
    { monId: 41, pos: 2 },
  ]
  const [left, right] = [
    { monId: 10, pos: 0 },
    { monId: 11, pos: 3 },
  ]

  it("answers an ally's contact", () => {
    const { at, unplayed } = doubles(
      '|move|p1a: Dugtrio|U-turn|p1b: Skarmory',
      '|-damage|p1b: Skarmory|80/100',
      '|-status|p1a: Dugtrio|psn|[from] ability: Effect Spore|[of] p1b: Skarmory',
    )
    expect(at(3)).toEqual([popIn(ally), ...added(near, 'psn'), popOut(ally)])
    expect(unplayed).toEqual([])
  })

  // Scene: Dugtrio's Poison Gas poisons both foes, and Tyranitar's Synchronize answers first.
  it("closes the first target's Synchronize before the second target's status", () => {
    const { at, unplayed } = doubles(
      '|move|p1a: Dugtrio|Poison Gas|p2a: Tyranitar|[spread] p2a,p2b',
      '|-status|p2a: Tyranitar|psn',
      '|-activate|p2a: Tyranitar|ability: Synchronize',
      '|-status|p1a: Dugtrio|psn',
      '|-status|p2b: Zapdos|psn',
    )
    expect(at(3)).toEqual([popIn(left)])
    expect(at(4)).toEqual([...added(near, 'psn'), popOut(left)])
    expect(at(5)).toEqual(added(right, 'psn'))
    expect(unplayed).toEqual([])
  })
})
