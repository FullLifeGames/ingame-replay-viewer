import { describe, expect, it } from 'vitest'

import { DOUBLES_NEXT, doublesScriptOf } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, constant } from './effect-testing.ts'
import { lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented double of REPLAY_NUMBERS: Alice's Dugtrio (mon ID 40) and Skarmory (41), Bob's
// Tyranitar (10) and Zapdos (11). An ability that raises a stat has HandlerDownload's, Speed
// Boost's, Defiant's, Justified's and Rattled's shape: BattleHandler_StatChange opens the holder's
// pop-up when the raise is valid, ServerControl_StatChangeCore puts the raise's ops and its line,
// and the pop-up closes (#202). Line 0 is `|turn|1`.
const DUGTRIO = 40
const ZAPDOS = 11

/** What the writer gives each line after `|turn|1`, by its offset, and what it lists unplayed. */
function written(...lines: string[]) {
  const script = doublesScriptOf('|turn|1', ...lines)
  const { actions, fallbacks } = writeScript(script, NUMBERS)
  const events = actions.flat()
  return {
    fallbacks,
    at: (offset: number) =>
      events
        .filter((event) => event.line === DOUBLES_NEXT + offset)
        .flatMap(({ commands }) => commands)
        .filter(({ command }) => command !== 'SC_HIDE_MSG_WINDOW'),
  }
}

const rose = (monId: number, stat: string, stages: number): ServerCommand[] => {
  const stage = constant(stat)
  return [
    cmd('SC_OP_RAISE_STAT_STAGE', monId, stage, stages),
    cmd('SC_STAT_UP_EFFECT', monId, stage, stages),
    {
      command: 'SC_MSG_SET',
      message: lineId(NUMBERS.text, GEN5_EFFECT_LINES.statRose),
      args: [monId, stage, stages],
    },
  ]
}

/** The raise inside the holder's pop-up. */
const popped = (monId: number, raise: readonly ServerCommand[]): ServerCommand[] => [
  cmd('SC_ABILITY_POPUP_IN', monId),
  ...raise,
  cmd('SC_ABILITY_POPUP_OUT', monId),
]

// Scene: Dugtrio comes in on Alice's side and Download raises its Attack, as the log names the
// stat; the stat the game's own Download picks before turn 1 can differ, as it reads our
// spreads (rules.ts).
describe('Download', () => {
  it.each([
    ['Attack', 'atk', 'BATTLEMON_ATTACK_STAGE'],
    ['Special Attack', 'spa', 'BATTLEMON_SP_ATTACK_STAGE'],
  ])('raises %s inside its holder’s pop-up', (_, stat, stage) => {
    const run = written(
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
      '|-ability|p1a: Dugtrio|Download|boost',
      `|-boost|p1a: Dugtrio|${stat}|1`,
    )
    expect(run.at(2)).toEqual(popped(DUGTRIO, rose(DUGTRIO, stage, 1)))
    expect(run.at(3)).toEqual([])
    expect(run.fallbacks).toEqual([])
  })
})

// Scene: Zapdos is hit by a Dark move and Justified raises its Attack, a Bug move and Rattled
// raises its Speed; a drop of Dugtrio's Speed makes Defiant raise its Attack by two.
describe('Justified, Rattled and Defiant', () => {
  it('raises a Pokémon hit by a Dark move in its pop-up, after the hit', () => {
    const run = written(
      '|move|p1a: Dugtrio|Crunch|p2b: Zapdos',
      '|-damage|p2b: Zapdos|80/100',
      '|-ability|p2b: Zapdos|Justified|boost',
      '|-boost|p2b: Zapdos|atk|1',
    )
    expect(run.at(3)).toEqual(popped(ZAPDOS, rose(ZAPDOS, 'BATTLEMON_ATTACK_STAGE', 1)))
    expect(run.fallbacks).toEqual([])
  })

  it('raises the Speed of a Pokémon that a Bug move hit, with Rattled', () => {
    const run = written(
      '|move|p1a: Dugtrio|Bug Buzz|p2b: Zapdos',
      '|-damage|p2b: Zapdos|80/100',
      '|-ability|p2b: Zapdos|Rattled|boost',
      '|-boost|p2b: Zapdos|spe|1',
    )
    expect(run.at(3)).toEqual(popped(ZAPDOS, rose(ZAPDOS, 'BATTLEMON_SPEED_STAGE', 1)))
  })

  it('raises the Attack by two after a drop with Defiant', () => {
    const run = written(
      '|move|p2a: Tyranitar|Icy Wind|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|90/100',
      '|-unboost|p1a: Dugtrio|spe|1',
      '|-ability|p1a: Dugtrio|Defiant|boost',
      '|-boost|p1a: Dugtrio|atk|2',
    )
    expect(run.at(4)).toEqual(popped(DUGTRIO, rose(DUGTRIO, 'BATTLEMON_ATTACK_STAGE', 2)))
    expect(run.fallbacks).toEqual([])
  })
})

// Scene: at the end of a turn Zapdos' Speed Boost raises its Speed. The turn's end puts each event
// in an action of its own, so the raise and its pop-up stand in the one event of the ability's
// line, whole in one block.
describe('Speed Boost at a turn’s end', () => {
  it('writes the pop-up and the raise in the ability’s own event', () => {
    const run = written(
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|80/100',
      '|',
      '|-ability|p2b: Zapdos|Speed Boost|boost',
      '|-boost|p2b: Zapdos|spe|1',
      '|upkeep',
      '|turn|2',
    )
    expect(run.at(4)).toContainEqual(cmd('SC_ABILITY_POPUP_IN', ZAPDOS))
    expect(run.at(4)).toContainEqual(cmd('SC_ABILITY_POPUP_OUT', ZAPDOS))
    expect(run.fallbacks).toEqual([])
  })

  it('shows the raise’s line in the block of the ability’s line', () => {
    const script = doublesScriptOf(
      '|turn|1',
      '|-ability|p2b: Zapdos|Download|boost',
      '|-boost|p2b: Zapdos|atk|1',
    )
    const { blocks } = buildGen5Replay(script, NUMBERS, 'gen5doublesou-1')
    const block = blocks.find(({ lines }) => lines.includes(DOUBLES_NEXT + 1))
    expect(block?.lines).toEqual([DOUBLES_NEXT + 1, DOUBLES_NEXT + 2])
  })

  it('lists an ability line unplayed where no raise follows', () => {
    const run = written(
      '|-ability|p2b: Zapdos|Download|boost',
      '|move|p2b: Zapdos|Splash|p2b: Zapdos',
    )
    expect(run.fallbacks).toEqual([expect.objectContaining({ event: 'ability', kind: 'unplayed' })])
  })
})
