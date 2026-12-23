// The jump to a turn on every test replay that Black 2 plays (#223), from both sides and to every
// turn: the model client (jump-client-testing.ts) ends where the whole replay leaves it, and the
// replay's own blocks go on from the turn.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { DOUBLES_REPLAYS, REPLAYS } from '../../script/testing.ts'
import { blockRoom } from '../adapter.ts'
import { packCommands } from '../server-cmd.ts'
import { blockTurns } from './block-turns.ts'
import { jumpTo } from './jump.ts'
import { ClientModel } from './jump-client-testing.ts'
import { buildGen5Replay, PLAYED_GENS } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

const PLAYED = [...REPLAYS, ...DOUBLES_REPLAYS].filter(({ log }) =>
  PLAYED_GENS.includes(buildBattleScript(log).gen),
)
const SEEN = PLAYED.flatMap(({ id, log }) =>
  (['p1', 'p2'] as const).map((near) => ({ id, near, log })),
)

/** A replay's jumps take up to 3 s alone; the limit stands far above it for a check under load. */
const LIMIT = 60_000

const ROOM = blockRoom(NUMBERS)

describe.each(SEEN)('each turn of $id with $near near', ({ id, near, log }) => {
  it('starts as the whole replay reaches it', { timeout: LIMIT }, () => {
    const script = buildBattleScript(log, near)
    const replay = buildGen5Replay(script, NUMBERS, id)
    const turns = blockTurns(script, replay.blocks)
    const whole = new ClientModel(NUMBERS, replay)
    let at = 0
    for (let turn = 1; turn <= (turns.at(-1) ?? 1); turn += 1) {
      const { blocks, from } = jumpTo(replay, { turns, turn }, NUMBERS)
      expect(turns.slice(0, from).every((one) => one < turn)).toBe(true)
      expect(turns.slice(from).every((one) => one >= turn)).toBe(true)
      for (; at < from; at += 1) whole.follow(replay.blocks[at]?.commands ?? [])
      const jumped = new ClientModel(NUMBERS, replay)
      for (const { commands } of blocks) jumped.follow(commands)
      expect(jumped.state(), `turn ${String(turn)}`).toEqual(whole.state())
      expect(blocks.filter((one) => packCommands(NUMBERS, one.commands).length > ROOM)).toEqual([])
    }
  })
})

// Scene: a new test replay joins the specs above by itself; this holds that the list is not empty.
it('covers every test replay of Gen 1 to 5 and the double', () => {
  expect(PLAYED.length).toBeGreaterThanOrEqual(18)
})
