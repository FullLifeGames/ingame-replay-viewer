import { describe, expect, it } from 'vitest'

import type { ServerCommand } from '../server-cmd.ts'
import { cmd, constant, effectScript, FIRST } from './effect-testing.ts'
import { singlePlayed } from './hit-item-testing.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40, against Tyranitar, mon ID 10.
const DUGTRIO = 40
const DUG = 'p1a: Dugtrio'
const TTAR = 'p2a: Tyranitar'
const { encore, disable } = NUMBERS.effects.moveConditions

/** The commands of line `at` after `|turn|1`. */
const written = (at: number, ...lines: string[]): ServerCommand[] =>
  writeScript(effectScript(...lines), NUMBERS)
    .actions.flat()
    .flatMap((event) => (event.line === FIRST + at ? event.commands : []))

/** The moves that SC_OP_UPDATE_USED_MOVE gives, as the menu reads them: whose, and which it
 * selected. */
const selected = (...lines: string[]) =>
  singlePlayed(lines).commands.flatMap(({ command, args }) =>
    command === 'SC_OP_UPDATE_USED_MOVE' ? [[args[0], args[5]]] : [],
  )

const move = (name: string, from = '') => `|move|${DUG}|${name}|${TTAR}${from}`
const CALL = [move('Sleep Talk'), move('Earthquake', '|[from]move: Sleep Talk')]
const TORMENT = [`|move|${TTAR}|Torment|${DUG}`, `|-start|${DUG}|Torment`]
const TURN = ['|', '|upkeep', '|turn|2']

// Scene: Dugtrio sleeps and its Sleep Talk calls Earthquake; then Tyranitar's Encore holds it to
// Sleep Talk, the move it selected.
describe('the last move that a Pokémon selected', () => {
  const holds = (lines: string[], name: string, acted: number) => {
    expect(written(lines.length, ...lines, `|-start|${DUG}|Encore`)[0]).toEqual(
      cmd(
        'SC_OP_SET_CONDITION',
        DUGTRIO,
        constant('CONDITION_ENCORE'),
        encore.base + acted + encore.perMove * gen5Move(name),
      ),
    )
  }

  it('Encore holds Sleep Talk, not the move it called', () => {
    holds([...CALL, `|move|${TTAR}|Encore|${DUG}`], 'Sleep Talk', encore.acted)
  })

  it('Encore holds the move of a locked turn', () => {
    const lines = [move('Outrage'), ...TURN, move('Outrage', '|[from]lockedmove')]
    holds([...lines, `|move|${TTAR}|Encore|${DUG}`], 'Outrage', encore.acted)
  })

  // Scene: the confused Dugtrio hits itself, which takes its action like a move.
  it('a hit on itself in confusion is the action of the turn', () => {
    const lines = [
      move('Earthquake'),
      ...TURN,
      `|-activate|${DUG}|confusion`,
      `|-damage|${DUG}|80/100|[from] confusion`,
      `|move|${TTAR}|Encore|${DUG}`,
    ]
    holds(lines, 'Earthquake', encore.acted)
  })

  // Scene: Dugtrio's Magic Bounce sends a move back before its own turn, so it has yet to act.
  it('a move that an ability sends back is no action of the turn', () => {
    const lines = [
      move('Earthquake'),
      ...TURN,
      `|move|${TTAR}|Toxic|${DUG}`,
      move('Toxic', '|[from]ability: Magic Bounce'),
      `|move|${TTAR}|Disable|${DUG}`,
    ]
    expect(written(lines.length, ...lines, `|-start|${DUG}|Disable|Earthquake`)[0]).toEqual(
      cmd(
        'SC_OP_SET_CONDITION',
        DUGTRIO,
        constant('CONDITION_DISABLE'),
        disable.base + disable.perMove * gen5Move('Earthquake'),
      ),
    )
  })
})

// Scene: Tyranitar torments Dugtrio. The client learns the last move of a Pokémon in torment alone,
// by SC_OP_UPDATE_USED_MOVE, and forgets it by itself as the Pokémon leaves.
describe('the last move under Torment', () => {
  const SLEEP_TALK = [DUGTRIO, gen5Move('Sleep Talk')]
  const QUAKE = [DUGTRIO, gen5Move('Earthquake')]

  it('Torment bars the last move, Sleep Talk itself', () => {
    expect(selected(...CALL, ...TORMENT)).toEqual([SLEEP_TALK])
    expect(selected(...TORMENT, ...CALL)).toEqual([SLEEP_TALK])
  })

  it('Torment on a Pokémon that has not moved bars nothing until it moves', () => {
    expect(selected(...TORMENT)).toEqual([])
    expect(selected(...TORMENT, ...TURN, move('Earthquake'))).toEqual([QUAKE])
  })

  it('stands at the end of the move, after its hit', () => {
    const lines = [...TORMENT, ...TURN, move('Earthquake'), `|-damage|${TTAR}|50/100`]
    expect(written(lines.length - 1, ...lines).at(-1)).toEqual(
      cmd(
        'SC_OP_UPDATE_USED_MOVE',
        DUGTRIO,
        1,
        0,
        0,
        gen5Move('Earthquake'),
        gen5Move('Earthquake'),
      ),
    )
  })

  it('names no target where the log names none', () => {
    const [last] = written(2, ...TORMENT, `|move|${DUG}|Splash|`).slice(-1)
    expect(last?.args[1]).toBe(NUMBERS.battle.posNone)
  })

  it.each([
    ['without Torment', []],
    ['once Torment ended', [...TORMENT, `|-end|${DUG}|Torment`]],
    [
      'after the Pokémon left and came back',
      [
        ...TORMENT,
        '|switch|p1a: Skarmory|Skarmory, M|100/100',
        '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
      ],
    ],
  ])('sends nothing %s', (_, before) => {
    expect(selected(...before, move('Earthquake'))).toEqual([])
  })

  it('takes no move from before a switch', () => {
    const lines = [
      move('Earthquake'),
      '|switch|p1a: Skarmory|Skarmory, M|100/100',
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
    ]
    expect(selected(...lines, ...TORMENT)).toEqual([])
  })
})
