// The side a picked replay is watched from (#215): a link's `?p2` opens it from player 2's side,
// and the choice keeps the loaded replay, so changing the side fetches nothing.

import { describe, expect, it } from 'vitest'

import replay994176 from '../../test/fixtures/replays/smogtours-gen3ou-994176.json'
import { readReplay } from '../script/replay'
import { createReplayChoice } from './replay-choice'
import { REPLAY_994052, REPLAY_994086, SHOWDOWN_994176 } from './session-testing'
import { streamOfLoaded } from './stream'

/** Showdown as a fake that answers 994176 and logs each URL it was asked for. */
function showdown() {
  const fetched: string[] = []
  const fetchJson = (url: string): Promise<unknown> => {
    fetched.push(url)
    return url === SHOWDOWN_994176
      ? Promise.resolve(replay994176)
      : Promise.reject(new Error(`${url} answered 404`))
  }
  return { fetched, choice: createReplayChoice(fetchJson) }
}

describe('the near side of a picked replay', () => {
  const LINK = 'https://replay.pokemonshowdown.com/smogtours-gen3ou-994176'
  const bytesFrom = (near: 'p1' | 'p2') =>
    streamOfLoaded(readReplay(replay994176), near).stream.bytes

  it('is player 2 for a link with ?p2, and the link stays the place of the pick', async () => {
    const { choice, fetched } = showdown()
    const summary = await choice.loadReplay(`${LINK}?p2`)
    expect(summary?.near).toBe('p2')
    expect((await choice.chosen())?.bytes).toEqual(bytesFrom('p2'))
    expect((await choice.chosen())?.place).toEqual({ source: 'link', replay: `${LINK}?p2` })
    expect(fetched).toEqual([SHOWDOWN_994176])
  })

  it('changes and changes back without a second fetch', async () => {
    const { choice, fetched } = showdown()
    const first = await choice.loadReplay(LINK)
    const place = (await choice.chosen())?.place
    const flipped = await choice.seeFrom('p2')
    expect(flipped?.near).toBe('p2')
    expect(flipped?.players).toEqual({ near: first?.players.far, far: first?.players.near })
    expect((await choice.chosen())?.bytes).toEqual(bytesFrom('p2'))
    expect((await choice.chosen())?.place).toEqual(place)
    expect(await choice.seeFrom('p1')).toEqual(first)
    expect((await choice.chosen())?.bytes).toEqual(bytesFrom('p1'))
    expect(fetched).toEqual([SHOWDOWN_994176])
  })

  it('is player 1 again at the next pick', async () => {
    const { choice } = showdown()
    await choice.pickTestReplay(REPLAY_994052)
    await choice.seeFrom('p2')
    expect((await choice.pickTestReplay(REPLAY_994086))?.near).toBe('p1')
  })

  it('has nothing to change before a pick', async () => {
    const { choice } = showdown()
    expect(await choice.seeFrom('p2')).toBeUndefined()
    expect(await choice.chosen()).toBeUndefined()
  })

  it('changes nothing while a pick is on its way', async () => {
    const { choice } = showdown()
    await choice.pickTestReplay(REPLAY_994052)
    const picking = choice.loadReplay(LINK)
    expect(choice.picking()).toBe(true)
    expect(await choice.seeFrom('p2')).toBeUndefined()
    expect((await picking)?.near).toBe('p1')
    expect(choice.picking()).toBe(false)
    expect((await choice.chosen())?.summary.near).toBe('p1')
  })

  it('counts a failed pick as over', async () => {
    const { choice } = showdown()
    await choice.loadReplay(LINK)
    await expect(choice.loadReplay('gen3ou-1')).rejects.toThrow('404')
    expect(choice.picking()).toBe(false)
    expect((await choice.seeFrom('p2'))?.near).toBe('p2')
  })

  it('waits for no pick that a newer one replaced', async () => {
    const choice = createReplayChoice(() => new Promise(() => undefined))
    void choice.loadReplay(LINK)
    await choice.pickTestReplay(REPLAY_994052)
    expect(choice.picking()).toBe(false)
    expect((await choice.seeFrom('p2'))?.near).toBe('p2')
  })

  it('takes the side asked for last', async () => {
    const { choice } = showdown()
    await choice.loadReplay(LINK)
    const first = choice.seeFrom('p2')
    const second = choice.seeFrom('p1')
    expect(await first).toBeUndefined()
    expect((await second)?.near).toBe('p1')
    expect((await choice.chosen())?.summary.near).toBe('p1')
  })

  it('leaves a newer pick alone', async () => {
    const { choice } = showdown()
    await choice.loadReplay(LINK)
    const flipping = choice.seeFrom('p2')
    const picking = choice.pickTestReplay(REPLAY_994052)
    expect(await flipping).toBeUndefined()
    expect((await picking)?.near).toBe('p1')
    expect((await choice.chosen())?.summary.id).toBe('smogtours-gen3ou-994052')
  })
})
