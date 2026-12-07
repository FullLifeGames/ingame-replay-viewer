// The far trainer's avatar (#161): a reconnect that names none keeps it, and one that spells no
// trainer class of the game is listed.
import { describe, expect, it } from 'vitest'

import { avatarClassDetail } from '../../script/details-team.ts'
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import { replayScript } from '../../script/testing.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

const ID = 'gen5ou-2718717830'

// Built once, outside the specs' time limit.
const SCRIPT = replayScript(ID)

type PlayerEvent = Extract<ScriptEvent, { kind: 'player' }>

const playerLine = (side: PlayerEvent['side'], line: number, avatar?: string): PlayerEvent => ({
  kind: 'player',
  line,
  side,
  name: side === 'far' ? 'Bob' : 'Alice',
  ...(avatar === undefined ? {} : { avatar }),
})

/** The far trainer's class and the avatar rows of the replay with `players` as its player lines. */
function avatarsOf(...players: PlayerEvent[]) {
  const rest = SCRIPT.events.filter((event) => event.kind !== 'player')
  const script: BattleScript = { ...SCRIPT, events: [...players, ...rest] }
  const { opponentClass, fallbacks } = buildGen5Replay(script, NUMBERS, ID)
  return { opponentClass, rows: fallbacks.filter(({ kind }) => kind === 'avatar') }
}

// Scene: the far player's connection drops and they join again; the log's second line of theirs
// names no avatar.
describe('the avatar of a side with several player lines', () => {
  const near = playerLine('near', 1, 'red')

  it('stays when a reconnect names none', () => {
    const found = avatarsOf(near, playerLine('far', 2, 'elesa'), playerLine('far', 3))
    expect(found).toEqual({ opponentClass: 'TRAINER_CLASS_LEADER_ELESA', rows: [] })
  })

  it('is the one a later line names', () => {
    const late = avatarsOf(near, playerLine('far', 2), playerLine('far', 3, 'elesa'))
    expect(late).toEqual({ opponentClass: 'TRAINER_CLASS_LEADER_ELESA', rows: [] })
    const changed = avatarsOf(near, playerLine('far', 2, '266'), playerLine('far', 3, 'elesa'))
    expect(changed).toEqual({ opponentClass: 'TRAINER_CLASS_LEADER_ELESA', rows: [] })
  })
})

// Scene: the far player's avatar is a number, which spells no class. The near trainer's class does
// not show in a battle, so the near avatar is never listed.
describe('an avatar with no trainer class in the game', () => {
  it('lists one row for the far side alone', () => {
    const { opponentClass, rows } = avatarsOf(
      playerLine('near', 1, '265'),
      playerLine('far', 2, '266'),
    )
    expect(opponentClass).toBe('TRAINER_CLASS_YOUNGSTER')
    expect(rows).toEqual([{ line: 2, kind: 'avatar', detail: avatarClassDetail('Youngster') }])
  })

  it('lists none for a side with no avatar, nor for a youngster', () => {
    expect(avatarsOf(playerLine('near', 1), playerLine('far', 2)).rows).toEqual([])
    expect(avatarsOf(playerLine('near', 1), playerLine('far', 2, 'youngster')).rows).toEqual([])
  })
})
