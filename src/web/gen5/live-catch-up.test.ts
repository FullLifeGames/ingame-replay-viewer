// Live play in a battle that is past turn 1 when the page comes to it, as after a reload of the
// Showdown tab (#260): the runs in their order, what the page says, and its cover.
import { describe, expect, it } from 'vitest'

import type { LiveGame } from '../../gen5/backend/live-testing'
import { PARK } from '../../gen5/direct-takeover'
import { AT_TURN } from '../../gen5/jump-run'
import { liveNumbers, livePage, planNames as names } from './live-testing'
import { CATCHING_UP, LIVE_ENDED, LIVE_PLAYING, LIVE_WAITING, OWN_LINE, STARTS } from './live-words'

// Invented numbers: sAdapters and the adapter's address in it, and the client's actions. None
// comes from the game.
const ADAPTERS = 0x0213a5c0
const ADDRESSES = { adapters: ADAPTERS, adapter: 0x02180000, actions: 0x02190000 }
const NUMBERS = liveNumbers({
  sAdapters: { name: 'sAdapters', kind: 'bss', address: ADAPTERS, module: 'ov1' },
  sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
})
const ROOM_ID = 'battle-gen5customgame-1'

/** Both players pick, then the server's messages. */
function turn(game: LiveGame, p1 = 'move 2', p2 = 'move 2') {
  game.battle.choose('p1', p1)
  game.battle.choose('p2', p2)
  game.battle.sendUpdates()
}

/** The page of a tab that reloaded once `play` was played: it has the whole battle at once. */
async function reloaded(play: (game: LiveGame) => void) {
  const page = livePage(NUMBERS, ROOM_ID, ADDRESSES)
  const { game, live } = page
  for (const player of ['p1', 'p2'] as const) game.battle.choose(player, 'team 1')
  game.battle.sendUpdates()
  play(game)
  /** The battle as the tab has it now. */
  const news = () => {
    live.rejoin(ROOM_ID, game.live.p1)
  }
  await live.load()
  news()
  live.picked(() => undefined)
  return { ...page, news }
}

const turns = (count: number) => (game: LiveGame) => {
  for (let i = 0; i < count; i += 1) turn(game)
}

/** The writes and waits of the last run, with no block's number. */
const last = ({ plans }: { plans: Parameters<typeof names>[0][] }) =>
  names(plans.at(-1)).filter((name) => /^(write|until|mark)/.test(name))

describe('live play in a battle past turn 1', () => {
  it('closes the first menu, skips to the turn and opens its menu', async () => {
    const page = await reloaded(turns(3))
    const { live, plans, end, said, covered, game } = page
    expect(plans).toHaveLength(1)
    expect(live.progress()).toMatchObject({ phase: 'entry', going: 4 })
    expect(said.at(-1)).toBe(CATCHING_UP)
    end()
    expect(names(plans[1]).filter((name) => /^(write|until)/.test(name))).toEqual([
      'write hold',
      'write close',
      'until closed',
      'write reopen',
    ])
    expect(live.progress()).toMatchObject({ phase: 'playing', going: 4 })
    expect(live.progress().pressing).toBeUndefined()
    end()
    expect(last(page)[0]).toBe('until guard')
    expect(last(page).at(-1)).toBe(`mark ${AT_TURN}`)
    expect(live.progress()).toMatchObject({ phase: 'playing', going: 4 })
    expect(said).not.toContain(LIVE_PLAYING)
    expect(covered).toEqual(['Going to turn 4'])
    end()
    expect(covered).toEqual(['Going to turn 4', 'lift'])
    expect(said.at(-1)).toBe(LIVE_PLAYING)
    expect(last(page)).toContain('write menu-turn')
    page.atPick()
    const rqid = game.live.p1.request?.rqid
    const scenery: unknown = expect.any(String)
    expect(live.progress()).toEqual({ phase: 'menu', menu: 'turn', rqid, builds: 2, scenery })
    expect(live.choices()).toEqual([])
  })

  // Scene: the player picked, reloaded Showdown and pressed the button (test of stage 3).
  it('says that a standing pick waits for Black 2, and offers the menu at the turn', async () => {
    const page = await reloaded(turns(3))
    const { live, end, line, game, atPick } = page
    live.own(game.live.p1.request?.rqid, 'unknown')
    expect(line()).toBe('Your pick stands. Black 2 is catching up.')
    end()
    live.own(game.live.p1.request?.rqid)
    expect(line()).toBe('You picked on Showdown. Black 2 is catching up.')
    end()
    end()
    atPick()
    expect(line()).toBe(OWN_LINE)
  })

  // Scene: the player picks on Showdown while the game starts, and two turns play.
  it('goes to the newest turn when more play during the entry', async () => {
    const page = await reloaded(turns(1))
    turn(page.game)
    page.news()
    turn(page.game)
    page.news()
    expect(page.covered).toEqual(['Going to turn 2', 'Going to turn 3', 'Going to turn 4'])
    page.end()
    page.end()
    const skip = page.plans.at(-1)
    page.end()
    expect(skip).toBe(page.plans[2])
    // Nothing of the turns before is left to play: the round is the turn's own.
    const round = last(page)
    expect(round).toContain('write menu-turn')
    expect(round.filter((name) => /^write b\d/.test(name)).length).toBeLessThan(3)
  })

  it('plays a turn that comes during the skip in sight', async () => {
    const page = await reloaded(turns(2))
    page.end()
    page.end()
    turn(page.game)
    page.news()
    expect(page.covered).toEqual(['Going to turn 3'])
    page.end()
    expect(page.covered).toEqual(['Going to turn 3', 'lift'])
    expect(last(page).some((name) => /^write b\d/.test(name))).toBe(true)
    expect(last(page)).toContain('write menu-turn')
  })

  it('plays the end of a battle that ends during the entry', async () => {
    const page = await reloaded(turns(2))
    page.game.battle.lose('p2')
    page.game.battle.sendUpdates()
    page.news()
    for (let runs = 0; runs < 4; runs += 1) page.end()
    expect(page.live.progress().phase).toBe('ended')
    expect(page.said.at(-1)).toBe(LIVE_ENDED)
    expect(page.covered).toEqual(['Going to turn 3', 'lift'])
    expect(page.live.choices()).toEqual([])
  })

  // Scene: the player's Starmie fainted, and the tab reloads while Showdown asks for the next one.
  it('opens the party list when the tab reloaded after a faint', async () => {
    const page = await reloaded((game) => {
      turn(game)
      while (game.live.p1.request?.requestType === 'move') turn(game, 'move 2', 'move 1')
      expect(game.live.p1.request?.requestType).toBe('switch')
    })
    page.end()
    page.end()
    page.end()
    expect(last(page)).toContain('write menu-fainted')
    page.atPick()
    expect(page.live.progress()).toMatchObject({ phase: 'menu', menu: 'fainted' })
  })

  it('takes the cover off when the play stops on the way', async () => {
    const page = await reloaded(turns(2))
    page.end()
    page.end('failed')
    expect(page.live.progress().phase).toBe('stopped')
    expect(page.live.progress().going).toBeUndefined()
    expect(page.covered.at(-1)).toBe('lift')
    expect(page.halts()).toBe(1)
  })

  // The near client that the skip writes to is read from the server at the first menu.
  it('stops by name where the game shows no client', async () => {
    const page = await reloaded(turns(2))
    page.ram.clear()
    page.ram.set(ADAPTERS, ADDRESSES.adapter)
    page.end()
    expect(page.live.progress().phase).toBe('stopped')
  })
})

// Scene: the player opens the battle at Team Preview and picks the game file some turns later.
describe('live play whose game file comes turns later', () => {
  it('skips to the newest turn, though the page heard the battle from its start', async () => {
    const page = livePage(NUMBERS, ROOM_ID, ADDRESSES)
    const { live, game, covered } = page
    await live.load()
    page.feed()
    page.preview()
    expect(live.progress()).toMatchObject({ phase: 'waiting', builds: 1 })
    page.turn('move 2', 'move 2')
    page.turn('move 2', 'move 2')
    expect(covered).toEqual([])
    live.picked(() => undefined)
    expect(covered).toEqual(['Going to turn 3'])
    expect(live.progress()).toMatchObject({ phase: 'entry', going: 3 })
    page.end()
    page.end()
    expect(last(page).at(-1)).toBe(`mark ${AT_TURN}`)
    page.end()
    expect(covered).toEqual(['Going to turn 3', 'lift'])
    const round = last(page)
    expect(round).toContain('write menu-turn')
    expect(round.filter((name) => /^write b\d/.test(name)).length).toBeLessThan(3)
    page.atPick()
    expect(live.progress()).toMatchObject({ phase: 'menu', rqid: game.live.p1.request?.rqid })
  })
})

// Scene: the tab reloads while the foe picks the Pokémon to send in, and no game file is picked.
describe('live play that comes late without the game file', () => {
  it('asks for the file, and then catches up', async () => {
    const page = livePage(NUMBERS, ROOM_ID, ADDRESSES)
    const { game, live, said } = page
    for (const player of ['p1', 'p2'] as const) game.battle.choose(player, 'team 1')
    game.battle.sendUpdates()
    turn(game)
    while (game.live.p1.request?.requestType === 'move') turn(game, 'move 1', 'move 2')
    expect(game.live.p1.request?.requestType).toBe('wait')
    await live.load()
    live.rejoin(ROOM_ID, game.live.p1)
    expect(said.at(-1)).toBe('Your battle is ready. Pick your Black 2 dump to play it here.')
    live.picked(() => undefined)
    expect(live.progress().phase).toBe('entry')
    expect(said.at(-1)).toBe(CATCHING_UP)
  })
})

const ASKS = 'Your battle is ready. Pick your Black 2 dump to play it here.'

describe('the status line until the game starts (#260)', () => {
  /** A page in a tab of its own, or one that asks for the file itself, as in the battle room. */
  async function loaded(asksFile: boolean) {
    const page = livePage(NUMBERS, ROOM_ID, ADDRESSES, { asksFile })
    await page.live.load()
    return page
  }
  const atTurn1 = (page: Awaited<ReturnType<typeof loaded>>) => {
    page.feed()
    page.preview()
  }

  it('asks for the file once a battle at turn 1 waits for it alone', async () => {
    const page = await loaded(false)
    page.feed()
    expect(page.said.at(-1)).toBe(LIVE_WAITING)
    page.preview()
    expect(page.said.at(-1)).toBe(ASKS)
  })

  // Scene: the room's prompt asks for the file, and the page joins once it has one.
  it('says nothing beside a prompt that asks for the file', async () => {
    const page = await loaded(true)
    expect(page.said.at(-1)).toBe('')
    atTurn1(page)
    expect(page.said.at(-1)).toBe('')
  })

  it('names turn 1 in the room only once it has read a battle before it', async () => {
    const page = await loaded(true)
    page.live.picked(() => undefined)
    expect(page.said.at(-1)).toBe('')
    expect(page.live.progress()).toEqual({ phase: 'waiting', builds: 0 })
    page.feed()
    expect(page.said.at(-1)).toBe(LIVE_WAITING)
    expect(page.live.progress()).toMatchObject({ phase: 'waiting', preview: true })
  })
})

describe('live play in a battle at turn 1 or before', () => {
  // Scene: the tab reloads at turn 1's open menu.
  it('starts as it does without a reload, under a cover for the boot alone', async () => {
    const page = await reloaded(() => undefined)
    expect(page.covered).toEqual([STARTS])
    const scenery: unknown = expect.any(String)
    expect(page.live.progress()).toEqual({ phase: 'entry', builds: 1, scenery })
    page.reach('takeover')
    expect(page.covered).toEqual([STARTS])
    page.reach(PARK)
    expect(page.covered).toEqual([STARTS, 'lift'])
    page.end()
    page.atPick()
    expect(page.live.progress()).toMatchObject({ phase: 'menu', menu: 'turn' })
    expect(page.plans).toHaveLength(2)
  })

  it('waits at Team Preview as it does without a reload', async () => {
    const page = livePage(NUMBERS, ROOM_ID, ADDRESSES)
    await page.live.load()
    page.live.rejoin(ROOM_ID, page.game.live.p1)
    page.live.picked(() => undefined)
    expect(page.live.progress().phase).toBe('waiting')
    page.feed()
    page.preview()
    expect(page.live.progress().phase).toBe('entry')
    expect(page.covered).toEqual([STARTS])
  })

  it('keeps the cover of a late battle past the park', async () => {
    const page = await reloaded(turns(2))
    page.reach(PARK)
    expect(page.covered).toEqual(['Going to turn 3'])
  })
})
