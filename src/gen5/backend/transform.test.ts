// Transform and Imposter (#262): HandlerTransform and HandlerImposter push BTL_HANDLER_TRANSFORM,
// and BattleHandler_Transform puts the pop-up of an Imposter, SC_TRANSFORM with the user and its
// target, the line that names both, and the pop-up's end. Every number of the game is invented.
import { describe, expect, it } from 'vitest'

import type { BattleScript } from '../../script/events.ts'
import { doublesScriptOf, scriptOf } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { cmd } from './switch-testing.ts'

// The invented single has Alice's Dugtrio at mon ID 40 and Bob's Tyranitar at 10; the double has
// Skarmory (41) beside Dugtrio and Zapdos (11) beside Tyranitar.
const [DUGTRIO, SKARMORY, TYRANITAR, ZAPDOS] = [40, 41, 10, 11]
const IMPOSTER = '[from] ability: Imposter'

const copies = (user: number, target: number): ServerCommand[] => [
  cmd('SC_TRANSFORM', user, target),
  {
    command: 'SC_MSG_SET',
    message: lineId(NUMBERS.text, GEN5_EFFECT_LINES.transformed),
    args: [user, target],
  },
]
const popped = (user: number, target: number): ServerCommand[] => [
  cmd('SC_ABILITY_POPUP_IN', user),
  ...copies(user, target),
  cmd('SC_ABILITY_POPUP_OUT', user),
]

/** What the writer gives the Transforms of `script`, and what it lists as unplayed. */
function written(script: BattleScript) {
  const { actions, fallbacks } = writeScript(script, NUMBERS)
  const lines = script.events.filter(({ kind }) => kind === 'transform').map(({ line }) => line)
  const own = actions.flat().filter(({ line }) => lines.includes(line))
  return {
    commands: own.flatMap(({ commands }) => commands),
    unplayed: fallbacks.filter(({ line }) => lines.includes(line)),
  }
}

describe('the move Transform', () => {
  // Scene: Dugtrio uses Transform on Tyranitar, and Tyranitar later on Dugtrio.
  it.each([
    ['the player’s', 'p1a: Dugtrio', 'p2a: Tyranitar', copies(DUGTRIO, TYRANITAR)],
    ['the foe’s', 'p2a: Tyranitar', 'p1a: Dugtrio', copies(TYRANITAR, DUGTRIO)],
  ])('plays %s as the command and the line, with no pop-up', (_, user, target, commands) => {
    const lines = [`|move|${user}|Transform|${target}`, `|-transform|${user}|${target}`]
    expect(written(scriptOf('|turn|1', ...lines))).toEqual({ commands, unplayed: [] })
  })
})

describe('Imposter as its Pokémon comes in', () => {
  const COMES_IN = [
    [
      'the player’s',
      ['|switch|p1a: Ditto|Ditto|100/100', `|-transform|p1a: Ditto|p2a: Tyranitar|${IMPOSTER}`],
      popped(DUGTRIO + 1, TYRANITAR),
    ],
    [
      'the foe’s',
      ['|switch|p2a: Ditto|Ditto|100/100', `|-transform|p2a: Ditto|p1a: Dugtrio|${IMPOSTER}`],
      popped(TYRANITAR + 1, DUGTRIO),
    ],
  ] as const

  it.each(COMES_IN)('plays %s inside its pop-up', (_, lines, commands) => {
    expect(written(scriptOf('|turn|1', ...lines))).toEqual({ commands, unplayed: [] })
  })

  // Scene: in a double Ditto comes in for the right one of a side and copies the foe across.
  it('copies the Pokémon that the log names in a double', () => {
    const near = [
      '|switch|p1b: Ditto|Ditto|100/100',
      `|-transform|p1b: Ditto|p2a: Tyranitar|${IMPOSTER}`,
    ]
    expect(written(doublesScriptOf('|turn|1', ...near)).commands).toEqual(
      popped(SKARMORY + 1, TYRANITAR),
    )
    const far = [
      '|switch|p2a: Ditto|Ditto|100/100',
      `|-transform|p2a: Ditto|p1b: Skarmory|${IMPOSTER}`,
    ]
    expect(written(doublesScriptOf('|turn|1', ...far)).commands).toEqual(
      popped(ZAPDOS + 1, SKARMORY),
    )
  })
})

describe('a Transform in the list beside the game', () => {
  const TRANSFORM = '|-transform|p1a: Dugtrio|p2a: Tyranitar'

  it('is no row of what Black 2 does not show', () => {
    const script = scriptOf('|turn|1', TRANSFORM)
    const line = script.events.at(-1)?.line
    const { fallbacks, blocks } = buildGen5Replay(script, NUMBERS, 'gen5-spec')
    expect(fallbacks.filter((one) => one.line === line)).toEqual([])
    expect(blocks.flatMap(({ lines }) => lines)).toContain(line)
  })

  // Scene: a leading Ditto's Imposter, which the game's own entry plays.
  it('has no command of ours before turn 1', () => {
    expect(written(scriptOf(`${TRANSFORM}|${IMPOSTER}`, '|turn|1'))).toEqual({
      commands: [],
      unplayed: [],
    })
  })
})
