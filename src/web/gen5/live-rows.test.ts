import { describe, expect, it } from 'vitest'

import { LIVE_TEAMS, LiveGame, setOf } from '../../gen5/backend/live-testing'
import { REPLAY_NUMBERS } from '../../gen5/backend/replay.fixtures'
import { gen5Move } from '../../gen5/backend/names'
import type { Gen5Block } from '../../gen5/backend/replay'
import type { MacroStep } from '../../gen5/macro'
import { droppedRow, type NotShownRow } from '../not-shown-list'
import type { NotShownList } from '../not-shown-parts'
import { LiveFollow } from './live-follow'
import { LiveList, liveRows } from './live-rows'
import { enteringPage, liveNumbers } from './live-testing'

// Invented numbers: sAdapters and the adapter's address in it, and the client's actions. None
// comes from the game.
const ADDRESSES = { adapters: 0x0213a5c0, adapter: 0x02180000, actions: 0x02190000 }
const NUMBERS = liveNumbers({
  sAdapters: { name: 'sAdapters', kind: 'bss', address: ADDRESSES.adapters, module: 'ov1' },
  sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
})
const ROOM = 'battle-gen5customgame-1'
/** A move's action kind, ten bits up, as the fixtures have it. */
const FIGHT = 11 * 2 ** 10

/** The 1-based log lines of a written list's rows, the closed part's among them. */
const linesOf = (list: NotShownList | undefined): number[] =>
  [...(list?.rows ?? []), ...(list?.apart?.rows ?? [])]
    .map(({ head }) => Number(/^Line (\d+)/.exec(head)?.[1]))
    .sort((a, b) => a - b)
const textsOf = (list: NotShownList | undefined): string[] =>
  [...(list?.rows ?? []), ...(list?.apart?.rows ?? [])].map(
    ({ head, kind, rest }) => `${head}${kind}${rest}`,
  )
/** The rows that say a Pokémon's set never shows. */
const unshownSets = (list: NotShownList | undefined) =>
  textsOf(list).filter((text) => text.includes('no moves, item or ability'))

/** A list with a row on each of the log's lines 1 to 8, and the lines of each list it writes. */
function eightRows(waits = Number.POSITIVE_INFINITY) {
  const rows: NotShownRow[] = Array.from({ length: 8 }, (_, line) =>
    droppedRow({ line, reason: 'chat', text: '|c|a|hi' }),
  )
  const written: number[][] = []
  const list = new LiveList((next) => {
    written.push(linesOf(next))
  })
  const follow = { rows: () => rows, endRows: () => rows, waits: () => waits }
  return { list, follow, written }
}

const block = (name: string, line: number): Gen5Block => ({ name, lines: [line], commands: [] })
const until = (name: string): MacroStep => ({
  kind: 'until',
  name,
  checks: [],
  holdFor: 1,
  limit: 1,
})
const write = (name: string): MacroStep => ({ kind: 'write', name, writes: [] })
/** A round of three blocks, of the 0-based lines 2, 4 and 6, and the wait for the pick. */
const ROUND = {
  kind: 'round' as const,
  log: '',
  blocks: [block('b1', 2), block('b2', 4), block('b3', 6)],
  plan: {
    steps: [
      ...['b1', 'b2', 'b3'].flatMap((name) => [write(name), until(name)]),
      write('menu-turn'),
      until('pick'),
    ],
    startFrame: 0,
    watch: [],
    stateMarks: [],
  },
}
const upTo = (line: number) => Array.from({ length: line }, (_, at) => at + 1)

describe('LiveList', () => {
  // Scene: a turn of two moves and its end plays in Black 2.
  it('shows a row once every block on or before its line has ended', () => {
    const { list, follow, written } = eightRows()
    list.queued(ROUND, follow)
    expect(written.at(-1)).toEqual(upTo(2))
    list.at(3)
    expect(written.at(-1)).toEqual(upTo(4))
    list.at(7)
    expect(written.at(-1)).toEqual(upTo(8))
  })

  // Scene: the first menu stands while the blocks of turn 0 wait to play.
  it('shows the rows below the first waiting block at the first menu', () => {
    const { list, follow, written } = eightRows(3)
    const hold = { ...ROUND, blocks: [], plan: { ...ROUND.plan, steps: [until('pick')] } }
    list.queued(hold, follow)
    expect(written.at(-1)).toEqual(upTo(3))
    list.at(0)
    expect(written.at(-1)).toEqual(upTo(3))
  })

  // Scene: the page stops in the middle of a round.
  it('keeps the list as it stands after a stop', () => {
    const { list, follow, written } = eightRows()
    list.queued(ROUND, follow)
    list.keep()
    list.at(7)
    list.ended(follow)
    expect(written).toEqual([upTo(2)])
  })

  // Scene: the Showdown tab answers first, and the page closes the open menu.
  it('writes nothing while the page closes a menu', () => {
    const { list, follow, written } = eightRows()
    list.queued({ ...ROUND, kind: 'close' }, follow)
    list.at(7)
    expect(written).toEqual([])
  })
})

// Scene: the build reads the log under the true names; the list shows Showdown's own.
it('takes the text of each row from the log at its line', () => {
  const dropped = [{ line: 1, reason: 'chat' as const, text: '|c|p1a: Mew (2)|hi' }]
  const [row] = liveRows({ dropped, fallbacks: [] }, '|\n|c|p1a: Mew|hi\n')
  expect(row?.text).toBe('|c|p1a: Mew|hi')
})

/** A follower that heard p1's messages of `game`, one at a time. */
function followed(game: LiveGame) {
  const follow = new LiveFollow()
  for (const text of game.messages.p1) {
    follow.receive(ROOM, text)
    follow.follow(REPLAY_NUMBERS)
  }
  return follow
}

const choose = (game: LiveGame, ...turns: (readonly [string, string])[]) => {
  for (const [p1, p2] of turns) {
    expect([game.battle.choose('p1', p1), game.battle.choose('p2', p2)]).toEqual([true, true])
    game.battle.sendUpdates()
  }
}

// Scene: of two Pokémon alike the second one transforms, and a disguised Zoroark pumps itself up;
// the game plays neither yet.
it('names a Pokémon as Showdown does: the second of two alike, and a disguise', () => {
  const mew = setOf('Mew', ['Splash', 'Transform'], { ability: 'Synchronize' })
  const foes = [setOf('Blissey', ['Splash'], { ability: 'Natural Cure' })]
  const alike = new LiveGame({ p1: [mew, mew], p2: foes })
  choose(alike, ['team 1', 'team 1'], ['switch 2', 'move 1'], ['move 2', 'move 1'])
  const fox = setOf('Zoroark', ['Focus Energy'], { ability: 'Illusion' })
  const last = setOf('Dragonite', ['Splash'], { ability: 'Inner Focus' })
  const disguised = new LiveGame({ p1: [fox, last], p2: foes })
  choose(disguised, ['team 1', 'team 1'], ['move 1', 'move 1'])
  for (const [game, kind, name] of [
    [alike, '|-transform|', 'Mew'],
    [disguised, '|-start|', 'Dragonite'],
  ] as const) {
    const follow = followed(game)
    const lines = follow.battle.log.split('\n')
    const rows = follow.rows()
    expect(rows.map(({ text }) => text)).toEqual(rows.map(({ line }) => lines[line - 1]))
    const own = rows.filter(({ text }) => text.startsWith(kind))
    expect(own.map(({ text }) => text.split('|')[2])).toEqual([`p1a: ${name}`])
  }
})

// Scene: turn 1 arrived, and no round took its blocks yet.
it('tells where the first waiting block stands, until a round takes it', () => {
  const game = new LiveGame(LIVE_TEAMS)
  choose(game, ['team 1', 'team 1'], ['move 1', 'move 1'])
  const follow = followed(game)
  const lines = follow.battle.log.split('\n')
  expect(follow.waits()).toBeLessThanOrEqual(lines.findIndex((l) => l.startsWith('|move|')))
  follow.take()
  expect(follow.waits()).toBe(Number.POSITIVE_INFINITY)
})

/** The page at the battle's first menu: the entry ended. */
async function atFirstMenu(more: Parameters<typeof enteringPage>[3] = {}) {
  const page = await enteringPage(NUMBERS, ROOM, ADDRESSES, more)
  page.end()
  page.atPick()
  return page
}

describe('the live page’s list', () => {
  // Scene: the dump is picked and the battle is ready, so Black 2 starts.
  it('stands empty from the start of Black 2 on', async () => {
    const { listed } = await enteringPage(NUMBERS, ROOM, ADDRESSES)
    expect(listed.map((list) => list.heading)).toEqual(['Not shown in the game (0)'])
  })

  // Scene: turn 1's menu stands; five foes have not come in.
  it('lists the format’s lines at the first menu, and no set that never shows', async () => {
    const { listed } = await atFirstMenu()
    expect(linesOf(listed.at(-1)).length).toBeGreaterThan(0)
    expect(listed.flatMap(unshownSets)).toEqual([])
  })

  // Scene: the Showdown tab plays on while Black 2 still plays turn 1: the foe's Focus Energy of
  // turn 2 has a row, which the round in hand does not hold.
  it('adds no row of a message that arrives while blocks play', async () => {
    const foe = setOf('Blissey', ['Splash', 'Focus Energy'], { ability: 'Natural Cure' })
    const teams = { p1: LIVE_TEAMS.p1, p2: [foe] }
    const { listed, game, pick, turn, end, live } = await atFirstMenu({ teams })
    pick(FIGHT + gen5Move('Hydro Pump'))
    turn('move 1')
    turn('move 1', 'move 2')
    expect(game.live.p1.log).toContain('|-start|p2a: Blissey|move: Focus Energy')
    expect(live.progress().phase).toBe('playing')
    const before = listed.length
    // Turn 1's round ends: the first list written then holds every row of its log.
    end()
    expect(linesOf(listed[before]).length).toBeGreaterThan(0)
    expect(textsOf(listed[before]).filter((text) => text.includes('Focus Energy'))).toEqual([])
  })

  // Scene: the battle ends after one turn, in which only the foe's lead moved.
  it('names the sets that never showed at the battle’s end alone', async () => {
    const page = await atFirstMenu()
    const { listed, game, feed, end, atPick, live, turn } = page
    turn('move 1')
    // The close of the first menu ran, and the round with turn 1 plays.
    end()
    game.battle.tie()
    game.battle.sendUpdates()
    feed()
    atPick()
    end()
    expect(listed.flatMap(unshownSets)).toEqual([])
    end()
    expect(live.progress().phase).toBe('ended')
    const sets = unshownSets(listed.at(-1))
    expect(sets).toHaveLength(LIVE_TEAMS.p2.length - 1)
    expect(sets.filter((text) => text.includes(LIVE_TEAMS.p2[0]?.species ?? ''))).toEqual([])
  })

  // Scene: a block of turn 1 does not play in time.
  it('keeps the list after a stop', async () => {
    const { listed, turn, end, atPick, live } = await atFirstMenu()
    turn('move 1')
    end()
    const before = listed.length
    end('failed')
    turn('move 1')
    // The hook still tells of the failed run's wait.
    atPick()
    expect(before).toBeGreaterThan(1)
    expect(live.progress().phase).toBe('stopped')
    expect(listed).toHaveLength(before)
  })
})
