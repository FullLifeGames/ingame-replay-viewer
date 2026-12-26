// A tab that reloads at some request of a live battle (#260), dry: the page then has the whole log
// and the request of now alone. For the battles that the live runs play, and at every third of
// their requests, the page must start from the same battle as one that played along, build the same
// blocks, know a jump to the turn, and list the player's party in the request's order. Without an
// own disguise or two alike the log gives the first request back; with them the page needs the one
// that it kept. The numbers are the fixtures', so this holds the commands and not the game.
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { baseSpecie } from '../src/gen5/backend/names.ts'
import { REPLAY_NUMBERS as NUMBERS } from '../src/gen5/backend/replay.fixtures.ts'
import type { LiveBattle } from '../src/live/battle.ts'
import { firstKept, type FirstKept } from '../src/web/live/first-kept.ts'
import { LiveFollow } from '../src/web/gen5/live-follow.ts'
import { ALIKE_SEED, LIVE_ROOM, LIVE_SEED, LiveRun } from './gen5-live-battle.ts'
import { DOUBLE_SEED, DoubleRun, LIVE_ROOM as DOUBLE_ROOM } from './gen5-live-double-battle.ts'

/** The spec looks at every third request: a build takes about 0.15 s. */
const EVERY = 3

/** A tab's store. */
function tabStore(): FirstKept {
  const kept = new Map<string, string>()
  return firstKept(() => ({
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  }))
}

/** A page that opened with the battle `now`. */
function opened(room: string, now: LiveBattle, kept?: FirstKept): LiveFollow {
  const follow = new LiveFollow(kept)
  follow.rejoin(room, now)
  follow.follow(NUMBERS)
  return follow
}

const partyOf = (request: Protocol.Request | undefined) =>
  request?.side?.pokemon.map(({ speciesForme }) => baseSpecie(speciesForme).name)

/** What the direct entry takes from the page's first request. */
const startOf = ({ first }: LiveFollow) => ({
  log: first?.log,
  party: first?.request.side,
  copies: first?.copies,
})

/** Plays `run` whole; `at` gets the battle at every request. */
function each(run: LiveRun | DoubleRun, at: (now: LiveBattle, name: string) => void): void {
  for (let act = run.next(); act !== undefined; act = run.next()) {
    const { request } = run.game.live.p1
    at(run.game.live.p1, `request ${String(request?.rqid)}, turn ${String(run.turn())}`)
    run.send(act.kind === 'late' ? act.instead.choice : act.option.choice)
  }
}

describe.each([
  { battle: 'the single', make: () => new LiveRun(LIVE_SEED), room: LIVE_ROOM, keeps: false },
  {
    battle: 'two alike and a Zoroark',
    make: () => new LiveRun(ALIKE_SEED, true),
    room: LIVE_ROOM,
    keeps: true,
  },
  { battle: 'the double', make: () => new DoubleRun(DOUBLE_SEED), room: DOUBLE_ROOM, keeps: true },
])('a reload in $battle', ({ make, room, keeps }) => {
  it(
    `builds the blocks of a page that played along, at one request in ${String(EVERY)}`,
    { timeout: 120_000 },
    () => {
      const kept = keeps ? tabStore() : undefined
      const along = new LiveFollow(kept)
      let looked = 0
      let count = 0
      each(make(), (now, name) => {
        along.rejoin(room, now)
        along.follow(NUMBERS)
        count += 1
        if (count % EVERY !== 0) return
        looked += 1
        const late = opened(room, now, kept)
        expect({ name, first: startOf(late) }).toEqual({ name, first: startOf(along) })
        expect({ name, blocks: late.replay?.blocks }).toEqual({
          name,
          blocks: along.replay?.blocks,
        })
        expect({ name, party: late.near().species }).toEqual({ name, party: partyOf(now.request) })
        const jump = late.skip(NUMBERS)
        expect(jump.from + late.take().length, name).toBe(late.replay?.blocks.length)
        expect(jump.blocks.length > 0, name).toBe(jump.from > 0)
      })
      expect(looked).toBeGreaterThan(4)
    },
  )
})
