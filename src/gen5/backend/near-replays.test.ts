// The Gen 5 replay seen from player 2's side (#220): each test replay of a generation Black 2
// plays, and the double, built with player 2 near, has player 2's trainer and party on the near
// side and the same blocks, lines and pages, with the result on the other side. The relation to the
// build with player 1 near is what counts; nothing is listed by hand.

import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { DOUBLES_REPLAYS, REPLAYS } from '../../script/testing.ts'
import type { Player } from '../../script/types.ts'
import { trainerClassOf } from '../trainer-class.ts'
import { replayEnd } from './end.ts'
import { buildGen5Replay, PLAYED_GENS } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

const PLAYED = [...REPLAYS, ...DOUBLES_REPLAYS].filter(({ log }) =>
  PLAYED_GENS.includes(buildBattleScript(log).gen),
)

const built = (id: string, log: string, near: Player) => {
  const script = buildBattleScript(log, near)
  return { replay: buildGen5Replay(script, NUMBERS, id), end: replayEnd(script) }
}

/** The last avatar that the log's `|player|` lines give `player`, or undefined. */
function avatarIn(log: string, player: Player): string | undefined {
  const lines = log.matchAll(new RegExp(`^\\|player\\|${player}\\|[^|\\n]*\\|([^|\\n]+)`, 'gm'))
  return [...lines].at(-1)?.[1]
}

const blocksSeen = (replay: ReturnType<typeof built>['replay']) =>
  replay.blocks.map(({ name, lines, print }) => ({ name, lines, print }))

describe.each(PLAYED)('the Gen 5 replay of $id with player 2 near', ({ id, log }) => {
  const usual = built(id, log, 'p1')
  const flipped = built(id, log, 'p2')

  it('swaps the trainers’ names and the parties, and keeps the background and the style', () => {
    const { player, opponent } = usual.replay.trainers
    expect(flipped.replay.trainers).toEqual({ player: opponent, opponent: player })
    const { parties } = usual.replay
    expect(flipped.replay.parties).toEqual({ player: parties.opponent, opponent: parties.player })
    expect(flipped.replay.background).toBe(usual.replay.background)
    expect(flipped.replay.style).toBe(usual.replay.style)
  })

  it('gives the far trainer the class that player 1’s avatar spells', () => {
    const avatar = avatarIn(log, 'p1')
    expect(flipped.replay.opponentClass).toBe(trainerClassOf(NUMBERS.entry.trainerClasses, avatar))
  })

  it('plays the same blocks on the same lines, with the same pages', () => {
    expect(blocksSeen(flipped.replay)).toEqual(blocksSeen(usual.replay))
  })

  it('gives the result to the other side', () => {
    const { result } = usual.end
    expect(flipped.end.messages).toEqual(usual.end.messages)
    if (result?.kind !== 'win') {
      expect(flipped.end.result).toEqual(result)
      return
    }
    const side = result.side === 'near' ? 'far' : 'near'
    expect(flipped.end.result).toEqual({ ...result, side })
  })
})

// Scene: a new test replay joins the specs above by itself; this holds that the list is not empty.
it('covers every Gen 1 to 5 test replay and the double', () => {
  expect(PLAYED.length).toBeGreaterThanOrEqual(17)
})
