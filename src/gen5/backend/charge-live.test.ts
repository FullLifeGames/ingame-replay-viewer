import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { hide, show } from './charge-testing.ts'
import { buildLiveReplay, liveStart, newBlocks } from './live-replay.ts'
import { setOf, startedBattle } from './live-testing.ts'
import type { Gen5Block } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

const [DRAGONITE, TYRANITAR] = [40, 10]

/** The blocks that the live page plays in each of `rounds`, each round's log built whole. Throws
 * where a build changes a block that the game played already. */
function livePlayed(move: string, rounds: readonly (readonly [string, string])[]) {
  const { game, script, request } = startedBattle(
    {
      p1: [
        setOf('Dragonite', [move], { ability: 'Inner Focus' }),
        setOf('Snorlax', ['Splash'], { ability: 'Thick Fat' }),
      ],
      p2: [
        setOf('Tyranitar', ['Splash'], { ability: 'Unnerve' }),
        setOf('Zapdos', ['Splash'], { ability: 'Pressure' }),
      ],
    },
    { format: 'gen5doublescustomgame' },
  )
  const start = liveStart(script, request, NUMBERS, 'battle-gen5doublescustomgame-1')
  let played: readonly Gen5Block[] = buildLiveReplay(script, NUMBERS, start).blocks
  return rounds.map(([mine, theirs]) => {
    game.battle.choose('p1', mine)
    game.battle.choose('p2', theirs)
    game.battle.sendUpdates()
    const { blocks } = buildLiveReplay(buildBattleScript(game.live.p1.log, 'p1'), NUMBERS, start)
    const fresh = newBlocks(played, blocks)
    played = blocks
    return fresh.flatMap(({ commands }) => commands)
  })
}

// Scene: the player's Dragonite charges on turn 1 of a live double, and the log names its target
// only as the move comes out on turn 2. The blocks of turn 1 played by then, so the release may not
// change them (#177).
describe('a two-turn move in live play', () => {
  const rounds = (first: string) =>
    [
      [`${first}, move 1`, 'move 1, move 1'],
      ['move 1, move 1', 'move 1, move 1'],
    ] as const

  it.each([
    ['Fly', 'move 1 1'],
    ['Fly', 'move 1 2'],
    ['Razor Wind', 'move 1'],
  ])('keeps the blocks of the first turn of %s by %s', (move, first) => {
    const [charge = [], release = []] = livePlayed(move, rounds(first))
    expect(charge.map(({ command }) => command)).toContain('SC_MOVE_ANIM')
    expect(release).toContainEqual(show(DRAGONITE))
  })

  it('hides both of a Sky Drop on turn 1 and shows both on turn 2', () => {
    const [charge = [], release = []] = livePlayed('Sky Drop', rounds('move 1 1'))
    expect(charge).toEqual(expect.arrayContaining([hide(DRAGONITE), hide(TYRANITAR)]))
    expect(release).toEqual(expect.arrayContaining([show(TYRANITAR), show(DRAGONITE)]))
  })
})
