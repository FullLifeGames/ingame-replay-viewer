import { describe, expect, it } from 'vitest'

import type { LiveBattle } from '../../live/battle'
import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import {
  anotherTab,
  fakeClient,
  FakeWindow,
  inRoom,
  JOIN,
  liveTabs,
  MOVE,
  OTHER,
  ROOM,
  TURN,
} from '../addon/testing'
import { startShowdownHalf } from '../addon/showdown'
import { SAID } from '../practice/live-said'
import { joinGame } from './join'

// Invented names and rooms. The Showdown half and the page half of the add-on run over one fake
// store (src/web/addon/testing.ts); the game is a fake that records what the page hands it.

/** A fake game: every message, rejoin and answer the page hands it, in order. */
function fakeGame() {
  const calls: (
    | { receive: string; room: string }
    | { rejoin: LiveBattle; room: string }
    | { answered: number; refusal?: string }
  )[] = []
  /** The request each look says the player's own pick on Showdown answers. */
  const owns: (number | undefined)[] = []
  const unread: true[] = []
  const live = {
    unread: () => void unread.push(true),
    own: (request: number | undefined) => void owns.push(request),
    receive: (room: string, text: string) => calls.push({ receive: text, room }),
    rejoin: (room: string, battle: LiveBattle) => calls.push({ rejoin: battle, room }),
    answered: (press: number, refusal?: string) =>
      calls.push({ answered: press, ...(refusal !== undefined && { refusal }) }),
  }
  return { live, calls, owns, unread }
}

/** Both tabs, the game, and the page's link line; `timers` holds each wait the page asked for. */
function joined({ join = true, over }: { join?: boolean; over?: (line: string) => void } = {}) {
  const tabs = liveTabs()
  const game = fakeGame()
  const lines: string[] = []
  const timers: { ms: number; then: () => void }[] = []
  const page = joinGame({
    addon: tabs.addon,
    live: game.live,
    say: (line) => lines.push(line),
    ...(over !== undefined && { over }),
    wait: (ms, then) => timers.push({ ms, then }),
  })
  if (join) page.join()
  const line = () => lines.at(-1)
  return { ...tabs, ...game, page, line, timers }
}

const fed = (calls: ReturnType<typeof fakeGame>['calls']) =>
  calls.flatMap((call) => ('receive' in call ? [call.receive] : []))

describe('a message that the page cannot read (#251)', () => {
  // Scene: the request names nobody at the second place, which the protocol library fails on. It
  // comes while the page follows the battle, or it is there when the player joins.
  it.each([true, false])(
    'ends the join with its sentence and tells the game (first: %s)',
    (first) => {
      const tabs = joined({ join: first })
      tabs.receive(
        inRoom(JOIN),
        inRoom(MOVE.replace('"active":[', '"active":[null,null,null,null,')),
      )
      if (!first) tabs.page.join()
      expect(tabs.line()).toBe(SAID.unread)
      expect(tabs.unread).toEqual([true])
      tabs.receive(inRoom(TURN))
      expect(tabs.line()).toBe(SAID.unread)
      expect(tabs.unread).toEqual([true])
      // A new press joins anew, and meets the same message while the tab holds it.
      tabs.page.join()
      expect(tabs.unread).toHaveLength(2)
    },
  )
})

describe('the game page joined through the add-on', () => {
  // Scene: the Showdown tab holds the battle; the player presses Join my battle on our page.
  it('hands the game every message once the player joins', () => {
    const tabs = joined({ join: false })
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    expect(tabs.calls).toEqual([])
    tabs.page.join()
    tabs.receive(inRoom(TURN))
    expect(tabs.calls).toEqual([JOIN, MOVE, TURN].map((receive) => ({ receive, room: ROOM })))
    expect(tabs.line()).toBe('')
  })

  // Scene: the page was reloaded while the add-on held a battle.
  it('follows a battle the add-on holds when the page opens', () => {
    const tabs = liveTabs()
    tabs.addon.join()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    const game = fakeGame()
    joinGame({ addon: tabs.addon, live: game.live, say: () => undefined, wait: () => undefined })
    expect(fed(game.calls)).toEqual([JOIN, MOVE])
  })

  // Scene: the player closes the Showdown tab, then opens the battle there again.
  it('says the Showdown tab’s state in the link line', () => {
    const tabs = joined()
    expect(tabs.line()).toBe(SAID.noBattle)
    tabs.receive(inRoom(JOIN))
    expect(tabs.line()).toBe(SAID.noBattle)
    tabs.receive(inRoom(MOVE))
    expect(tabs.line()).toBe('')
    tabs.showdown.fire('pagehide')
    expect(tabs.line()).toBe(SAID.closed)
    tabs.showdown.fire('pageshow', true)
    expect(tabs.line()).toBe('')
  })

  // Scene: the player closes the battle's room in Showdown and opens it again in the same tab.
  it('says that the battle is gone and plays on when the tab opens it again', () => {
    const tabs = joined()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.receive(inRoom('|deinit'))
    expect(tabs.line()).toBe(SAID.gone)
    tabs.page.chose({ press: 1, choice: 'move 1|7' })
    expect(tabs.calls.at(-1)).toEqual({ answered: 1, refusal: 'no-battle' })
    tabs.clock.advance(1_000)
    tabs.receive(inRoom(`${JOIN}\n${TURN}`), inRoom(MOVE.replace('"rqid":7', '"rqid":8')))
    // The battle is back, so the refused pick's sentence no longer holds.
    expect(tabs.line()).toBe('')
    expect(tabs.calls.filter((call) => 'rejoin' in call)).toHaveLength(1)
    expect(fed(tabs.calls).at(-1)).toContain('"rqid":8')
    expect(tabs.sent).toEqual([])
    tabs.page.chose({ press: 2, choice: 'move 1|8' })
    expect(tabs.sent.map(({ args }) => args)).toEqual([['/choose move 1|8', ROOM]])
    expect(tabs.line()).toBe('')
  })

  // Scene: a stored value of another add-on's version or shape.
  it('reads no battle of another version or shape', () => {
    const tabs = joined()
    tabs.shared.tab().set(RELAY_KEYS.battle, { version: RELAY_VERSION, room: ROOM, messages: 7 })
    expect(tabs.line()).toBe(SAID.noBattle)
    expect(tabs.calls).toEqual([])
  })

  // Scene: a pick in the game goes out through the Showdown tab; one arrives too late.
  it('hands each pick to the Showdown tab and its answer to the game', () => {
    const tabs = joined()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.page.chose({ press: 1, choice: 'move 1|7' })
    expect(tabs.sent.map(({ args }) => args)).toEqual([['/choose move 1|7', ROOM]])
    tabs.receive(inRoom(TURN), inRoom(MOVE.replace('"rqid":7', '"rqid":8')))
    tabs.page.chose({ press: 2, choice: 'move 1|7' })
    expect(tabs.calls.filter((call) => 'answered' in call)).toEqual([
      { answered: 1 },
      { answered: 2, refusal: 'late' },
    ])
    expect(tabs.line()).toBe('')
  })

  // Scene: the Showdown tab refuses a pick for another reason than time.
  it('says why the Showdown tab refused a pick', () => {
    const tabs = joined()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.page.chose({ press: 1, choice: 'team 1|7' })
    expect(tabs.calls.at(-1)).toEqual({ answered: 1, refusal: 'kind' })
    expect(tabs.line()).toBe(SAID.refusals.kind)
    expect(tabs.line()).toMatch(/Install the add-on again/)
    tabs.page.chose({ press: 2, choice: 'move 1|7' })
    expect(tabs.line()).toBe('')
  })

  // Scene: the Showdown tab lost its connection; the player picks, reconnects there and picks again.
  it('says that the Showdown tab is offline, until the next pick', () => {
    const tabs = joined()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    Object.assign(tabs.client, { isDisconnected: true })
    tabs.page.chose({ press: 1, choice: 'move 1|7' })
    expect(tabs.sent).toEqual([])
    expect(tabs.calls.at(-1)).toEqual({ answered: 1, refusal: 'offline' })
    expect(tabs.line()).toBe('Your Showdown tab is offline. Reconnect there, then pick again.')
    Object.assign(tabs.client, { isDisconnected: false })
    tabs.page.chose({ press: 2, choice: 'move 1|7' })
    expect(tabs.sent).toHaveLength(1)
    expect(tabs.calls.at(-1)).toEqual({ answered: 2 })
    expect(tabs.line()).toBe('')
  })

  // Scene: the browser ended the Showdown tab with no word, and the pick waits.
  it('asks for the Showdown tab when a pick has no answer after 10 s', () => {
    const tabs = joined()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.showdownStore.close()
    tabs.page.chose({ press: 1, choice: 'move 1|7' })
    const waits = tabs.timers.filter(({ ms }) => ms === 10_000)
    expect(waits).toHaveLength(1)
    waits[0]?.then()
    expect(tabs.line()).toBe(SAID.noAnswer)
  })

  // Scene: the Showdown tab was gone when the game picked; the player opens the battle again,
  // and the server asks the same request with no choice held. The battle's first message held its
  // opening alone; the join after the reload holds the whole log.
  it('opens the menu again for a pick the reloaded tab never sent', () => {
    const tabs = joined()
    const start = JOIN.indexOf('|player|')
    tabs.receive(inRoom(JOIN.slice(0, start)), inRoom(JOIN.slice(start)), inRoom(MOVE))
    tabs.showdownStore.close()
    tabs.page.chose({ press: 1, choice: 'move 1|7' })
    tabs.clock.advance(1_000)
    const again = new FakeWindow()
    const reloaded = fakeClient()
    again.app = reloaded.client
    startShowdownHalf(again, tabs.shared.tab(), tabs.clock)
    const before = tabs.calls.length
    for (const text of [inRoom(JOIN), inRoom(MOVE)]) reloaded.client.receive(text)
    // The tab writes the battle once its request proves it the player's, so the join and the
    // request come in one value: the game rejoins with the log it played, and the request judges
    // the pick.
    const [rejoin, answer, ...rest] = tabs.calls.slice(before)
    expect(rejoin).toMatchObject({ room: ROOM, rejoin: { request: { rqid: 7 } } })
    expect([answer, ...rest]).toEqual([{ answered: 1, refusal: 'lost' }])
    expect(tabs.line()).toBe(SAID.lost)
  })

  // Scene: the player opens the battle in a second Showdown tab; chat comes after a pick.
  it('loses no pick to a second Showdown tab of the battle', () => {
    const tabs = joined()
    const next = MOVE.replace('"rqid":7', '"rqid":8')
    tabs.receive(inRoom(JOIN), inRoom(MOVE), inRoom(TURN), inRoom(next))
    tabs.clock.advance(1_000)
    const second = new FakeWindow()
    const client = fakeClient()
    second.app = client.client
    startShowdownHalf(second, tabs.shared.tab(), tabs.clock, 'second')
    for (const text of [inRoom(`${JOIN}\n${TURN}`), inRoom(next)]) client.client.receive(text)
    tabs.page.chose({ press: 1, choice: 'move 1|8' })
    const chat = inRoom('|c|☆Bob|hi')
    tabs.receive(chat)
    client.client.receive(chat)
    expect(tabs.sent.length + client.sent.length).toBe(1)
    expect(tabs.calls.filter((call) => 'answered' in call)).toEqual([{ answered: 1 }])
    expect(tabs.line()).toBe('')
  })

  // Scene: the player pressed Join my battle and started no battle for two hours. The press
  // lapsed, so a battle that starts now stays in the Showdown tab until the next press.
  it('asks for a new press once two hours went by without a battle', () => {
    const tabs = joined()
    const [lapse] = tabs.timers
    expect(lapse?.ms).toBe(2 * 60 * 60 * 1000)
    tabs.clock.advance(2 * 60 * 60 * 1000)
    lapse?.then()
    expect(tabs.line()).toBe('Press Join my battle again.')
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    expect(tabs.line()).toBe('Press Join my battle again.')
    tabs.page.join()
    expect(fed(tabs.calls)).toEqual([JOIN, MOVE])
    expect(tabs.line()).toBe('')
  })

  it('asks for no new press while the battle plays, or after a later press', () => {
    const tabs = joined()
    tabs.page.join()
    tabs.timers[0]?.then()
    expect(tabs.line()).toBe(SAID.noBattle)
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.timers[1]?.then()
    expect(tabs.line()).toBe('')
  })

  // Scene: the player closes the battle's Showdown tab and opens another battle. A press of Join
  // counts for one battle, so the other battle waits for the next press.
  it('feeds another battle only after the next press of Join', () => {
    const tabs = joined()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.showdown.fire('pagehide')
    const other = anotherTab(tabs, 'other')
    other.receive(inRoom(JOIN, OTHER), inRoom(MOVE, OTHER))
    expect(fed(tabs.calls)).toEqual([JOIN, MOVE])
    expect(tabs.line()).toBe(SAID.closed)
    tabs.page.join()
    expect(tabs.calls.at(-1)).toEqual({ receive: MOVE, room: OTHER })
    expect(tabs.line()).toBe('')
  })

  // Scene: the battle ends; the add-on lets it go, and the line keeps the result.
  it('lets the battle go at its end', () => {
    const tabs = joined()
    tabs.receive(inRoom(JOIN), inRoom(MOVE), inRoom('|\n|win|Alice'))
    expect(fed(tabs.calls)).toEqual([JOIN, MOVE, '|\n|win|Alice'])
    expect(tabs.line()).toBe(SAID.won('Alice'))
    expect([...tabs.shared.values.keys()]).toEqual([])
    const calls = tabs.calls.length
    tabs.receive(inRoom(TURN))
    expect(tabs.calls).toHaveLength(calls)
  })

  // Scene: Emerald plays the last turn for a while after the log holds the result.
  it('gives the result to `over` when the page asks for it, and to `say` otherwise', () => {
    const results: string[] = []
    const tabs = joined({ over: (line) => results.push(line) })
    tabs.receive(inRoom(JOIN), inRoom(MOVE), inRoom('|\n|win|Alice'))
    expect(results).toEqual([SAID.won('Alice')])
    expect(tabs.line()).not.toBe(SAID.won('Alice'))
  })
})

describe('the player’s own pick on Showdown, through the page’s join (#247)', () => {
  // Scene: the player clicks a move among Showdown's own buttons, then Cancel.
  it('tells the game which request it answers, and that it is gone', () => {
    const tabs = joined()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    expect(tabs.owns.at(-1)).toBeUndefined()
    tabs.client.send('/choose move 1|7', ROOM)
    expect(tabs.owns.at(-1)).toBe(7)
    expect(tabs.line()).toBe('')
    tabs.client.send('/undo', ROOM)
    expect(tabs.owns.at(-1)).toBeUndefined()
  })

  it('says nothing of it once the tab left the battle', () => {
    const tabs = joined()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.client.send('/choose move 1|7', ROOM)
    tabs.receive(inRoom('|deinit'))
    expect(tabs.owns.at(-1)).toBeUndefined()
  })
})
