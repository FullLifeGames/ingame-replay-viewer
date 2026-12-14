// The condition turn check in live play (#202): Black 2's menu reads the client's own count of
// Taunt, Encore and a bind, so the check of a turn's end has to play before the next menu opens.
import { describe, expect, it } from 'vitest'

import { CONDITION_TURNS, conditionGame } from '../../gen5/backend/live-conditions-testing'
import type { Gen5Block } from '../../gen5/backend/replay'
import { REPLAY_NUMBERS } from '../../gen5/backend/replay.fixtures'
import { LiveFollow } from './live-follow'

/** The battle as the page follows it, message by message: the log that each request for a move
 * opened the menu on, and the blocks that play before it. The page throws where a message changes a
 * block it played (newBlocks). */
function played() {
  const follow = new LiveFollow()
  const rounds: { log: string; blocks: Gen5Block[] }[] = []
  for (const message of conditionGame().messages.p1) {
    follow.receive('battle-gen5customgame-1', message)
    follow.follow(REPLAY_NUMBERS)
    if (follow.battle.request?.requestType !== 'move') continue
    rounds.push({ log: follow.battle.log, blocks: follow.take() })
  }
  return rounds
}

/** The conditions the log of a round leaves on the near Pokémon. */
function standing(log: string): string[] {
  const on = new Set<string>()
  for (const line of log.split('\n')) {
    const [, kind = '', who = '', effect = ''] = line.split('|')
    if (!who.startsWith('p1a')) continue
    const name = effect.replace(/^move: /, '')
    if (kind === '-start' || (kind === '-activate' && name === 'Wrap')) on.add(name)
    if (kind === '-end') on.delete(name)
  }
  return [...on]
}

const CHECK = 'SC_OP_CONDITION_TURN_CHECK'

// Scene: the foe taunts Blissey, then gives it an Encore, then wraps it, in a battle of Showdown's
// simulator. Each request for a move opens the menu on the blocks of the log before it.
describe('the condition turn check in live play', () => {
  const rounds = played()

  it('finds the turn line in the log of every request for a move', () => {
    expect(rounds).toHaveLength(CONDITION_TURNS.length + 1)
    const ends = rounds.map(({ log }) => log.trimEnd().split('\n').at(-1))
    expect(ends).toEqual(rounds.map((_, at) => `|turn|${String(at + 1)}`))
  })

  it('holds one check before the menu of each turn that a condition stands into', () => {
    const held = rounds.map(({ log }) => standing(log))
    expect(new Set(held.flat())).toEqual(new Set(['Taunt', 'Encore', 'Wrap']))
    const checks = rounds.map(
      ({ blocks }) =>
        blocks.flatMap(({ commands }) => commands).filter(({ command }) => command === CHECK)
          .length,
    )
    expect(checks).toEqual(held.map((names) => (names.length > 0 ? 1 : 0)))
  })
})
