import { describe, expect, it } from 'vitest'

import { LiveGame, setOf } from '../../gen5/backend/live-testing'
import { type BattleValue, goesOn, RELAY_VERSION } from '../../live/relay'
import type { Player } from '../../script/types'
import { answerFor, chosen, type LiveLink, linkOn, NO_LINK } from './link'

// Invented rooms; the battles run in @pkmn/sim, and the first player's connection gets the
// messages. Seismic Toss takes a fixed 100 HP, so no Pokémon faints within the specs' turns.
const ROOM = 'battle-gen5customgame-1000000001'
const OTHER = 'battle-gen5customgame-1000000002'
const PLAYERS: readonly Player[] = ['p1', 'p2']
/** A message after the request, which asks nothing. */
const TURN_TEXT = '|\n|turn|2'

const toss = (species: string) => setOf(species, ['Seismic Toss'])

/** A battle after Team Preview, at turn 1. */
function battle(): LiveGame {
  const game = new LiveGame({ p1: [toss('Blissey')], p2: [toss('Chansey')] })
  for (const player of PLAYERS) game.battle.choose(player, 'team 1')
  game.battle.sendUpdates()
  return game
}

/** Plays `rounds` turns of `game`. */
function play(game: LiveGame, rounds: number): LiveGame {
  for (let round = 0; round < rounds; round += 1) {
    for (const player of PLAYERS) game.battle.choose(player, 'move 1')
    game.battle.sendUpdates()
  }
  return game
}

const value = (messages: readonly string[], room = ROOM): BattleValue => ({
  version: RELAY_VERSION,
  room,
  messages,
  state: 'playing',
})

/** The link once it fed every message `game` sent so far. */
const fedAll = (game: LiveGame): LiveLink => linkOn(NO_LINK, value(game.messages.p1)).link

/** The list a reloaded Showdown tab writes: the join with `log`, then each of `after`. */
const reloaded = (log: string, ...after: string[]): BattleValue =>
  value([`|init|battle\n${log}`, ...after])

/** The last request message the first player got. */
const lastRequest = (game: LiveGame): string =>
  game.messages.p1.findLast((text) => text.startsWith('|request|')) ?? ''

describe('the link between the relay and the game', () => {
  // Scene: the Showdown tab passes the battle as it comes, one message at a time, and once two
  // at a time when the page was busy.
  it('hands the game each message once, in order', () => {
    const game = play(battle(), 2)
    const all = game.messages.p1
    let link = NO_LINK
    const fed: string[] = []
    for (const end of [1, 2, 4, ...all.map((_, at) => at + 1).slice(4)]) {
      const linked = linkOn(link, value(all.slice(0, end)))
      fed.push(...linked.feed)
      link = linked.link
      expect(linked.rejoin).toBeUndefined()
    }
    expect(fed).toEqual(all)
    expect(link.battle.log).toBe(game.live.p1.log)
  })

  // Scene: after turn 2 the player reloads the Showdown tab; the join holds the log through turn
  // 3, and the request follows.
  it('follows a reloaded Showdown tab from where the game stands', () => {
    const game = play(battle(), 1)
    const link = fedAll(game)
    const played = link.battle.log
    play(game, 1)
    const linked = linkOn(link, reloaded(game.live.p1.log, lastRequest(game)))
    expect(linked.feed).toEqual([])
    expect(linked.rejoin?.log).toBe(game.live.p1.log)
    expect(linked.rejoin?.log.startsWith(played)).toBe(true)
    expect(linked.rejoin?.log).toMatch(/\|turn\|3\n$/)
    expect(linked.rejoin?.request?.rqid).toBe(game.live.p1.request?.rqid)
    expect(linked.lost).toBeUndefined()
  })

  // Scene: the reloaded tab's first value holds the join's head alone.
  it('waits while a reloaded log is shorter than the one played', () => {
    const game = battle()
    const head = game.live.p1.log
    const seen = game.messages.p1.length
    play(game, 2)
    const link = fedAll(game)
    const waiting = linkOn(link, reloaded(head))
    expect(waiting).toMatchObject({ feed: [] })
    expect(waiting.rejoin).toBeUndefined()
    const rest = game.messages.p1.slice(seen)
    const whole = linkOn(waiting.link, reloaded(head, ...rest))
    expect(whole.feed).toEqual([])
    expect(whole.rejoin?.log).toBe(game.live.p1.log)
  })

  // Scene: the reloaded log reads an earlier damage line otherwise.
  it('hands on a log that does not go on', () => {
    const game = play(battle(), 2)
    const link = fedAll(game)
    const log = game.live.p1.log.replace(
      /(\|-damage\|p2a: Chansey\|)(\d+)/,
      (_, line: string, hp: string) => `${line}${String(Number(hp) - 1)}`,
    )
    expect(log).not.toBe(game.live.p1.log)
    const linked = linkOn(link, reloaded(log, lastRequest(game)))
    expect(linked.rejoin?.log).toBe(log)
    expect(goesOn(link.battle.log, log)).toBe(false)
  })

  // Scene: the game's pick waited in the store while the Showdown tab was closed; the tab comes
  // back and the server asks the same request again (D4).
  it('says a pick was lost when the reloaded tab asks the answered request again', () => {
    const game = battle()
    const rqid = String(game.live.p1.request?.rqid)
    const link = chosen(fedAll(game), 1, 4, `move 1|${rqid}`)
    const back = reloaded(game.live.p1.log, lastRequest(game))
    const lost = linkOn(link, back)
    expect(lost.lost).toBe(1)
    const again = reloaded(`|j|☆Carol\n${game.live.p1.log}`, lastRequest(game))
    expect(linkOn(lost.link, again).rejoin).toBeDefined()
    expect(linkOn(lost.link, again).lost).toBeUndefined()
    const held = reloaded(game.live.p1.log, `${lastRequest(game)}\n|sentchoice|move 1|${rqid}`)
    expect(linkOn(link, held).lost).toBeUndefined()
  })

  // Scene: as the pinned server sends it, the reloaded tab gets the join with the whole log first,
  // and the open request in a message of its own after it, with `|sentchoice|` beside it when the
  // server holds a choice.
  it('says a pick was lost when the request follows the reloaded join', () => {
    const game = battle()
    const rqid = String(game.live.p1.request?.rqid)
    const link = chosen(fedAll(game), 1, 4, `move 1|${rqid}`)
    const joinAlone = linkOn(link, reloaded(game.live.p1.log))
    expect([joinAlone.feed, joinAlone.rejoin, joinAlone.lost]).toEqual([[], undefined, undefined])
    const asked = linkOn(joinAlone.link, reloaded(game.live.p1.log, lastRequest(game)))
    expect([asked.feed, asked.lost]).toEqual([[lastRequest(game)], 1])
    expect(
      linkOn(asked.link, reloaded(game.live.p1.log, lastRequest(game), TURN_TEXT)).lost,
    ).toBeUndefined()
    // The add-on cuts the choice out of the line (#270); one of an earlier build hands it on.
    for (const choice of ['', `move 1|${rqid}`]) {
      const held = `${lastRequest(game)}\n|sentchoice|${choice}`
      const again = linkOn(joinAlone.link, reloaded(game.live.p1.log, held))
      expect([again.lost, again.link.battle.choice]).toEqual([undefined, choice])
    }
  })

  // Scene: the server refuses the pick it held at the join. The add-on hands on the refusal's kind
  // alone (#270): the pick is gone, and it counts as refused, not as lost.
  it.each(['[Invalid choice]', '[Unavailable choice]'])(
    'reads a refusal without its reason: %s',
    (kind) => {
      const game = battle()
      const { log, request } = game.live.p1
      const link = chosen(fedAll(game), 1, 4, `move 1|${String(request?.rqid)}`)
      const list = [`${lastRequest(game)}\n|sentchoice|`, `|error|${kind}`]
      const linked = linkOn(linkOn(link, reloaded(log)).link, reloaded(log, ...list))
      expect([linked.feed, linked.lost]).toEqual([list, undefined])
      expect(linked.link.battle).toMatchObject({ request, choice: undefined, error: kind })
    },
  )

  // Scene: the player reloads the Showdown tab while the game's menu stands open. The join with the
  // whole log comes first, the open request in a message of its own after it, then the player's
  // line again: the game keeps the battle it holds, so its menu stays open.
  it('keeps the open menu through a reloaded join that adds nothing', () => {
    const game = play(battle(), 1)
    const link = fedAll(game)
    const { log } = game.live.p1
    const joinAlone = linkOn(link, reloaded(log))
    expect([joinAlone.feed, joinAlone.rejoin, joinAlone.lost]).toEqual([[], undefined, undefined])
    expect(joinAlone.link.battle).toBe(link.battle)
    const asked = linkOn(joinAlone.link, reloaded(log, lastRequest(game)))
    expect([asked.feed, asked.rejoin, asked.lost]).toEqual([
      [lastRequest(game)],
      undefined,
      undefined,
    ])
    expect(asked.link.battle.log).toBe(log)
    expect(asked.link.battle.request?.rqid).toBe(game.live.p1.request?.rqid)
    const next = linkOn(asked.link, reloaded(log, lastRequest(game), TURN_TEXT))
    expect(next.feed).toEqual([TURN_TEXT])
  })

  // Scene: the player reloads the Showdown tab before the add-on wrote the pick. The reloaded tab
  // writes the very list the page fed, the join and the open request, under a claim of its own.
  it('says a pick was lost when a reloaded tab writes the list the page fed', () => {
    const game = battle()
    const rqid = String(game.live.p1.request?.rqid)
    const first = { tab: 'a', joined: 10, press: 1 }
    const list = [`|init|battle\n${game.live.p1.log}`, lastRequest(game)]
    const fed = linkOn(NO_LINK, { ...value(list), claim: first }).link
    const link = chosen(fed, 1, 4, `move 1|${rqid}`)
    const again = linkOn(link, { ...value(list), claim: { ...first, press: 2 } })
    expect([again.feed, again.rejoin, again.lost]).toEqual([[], undefined, undefined])
    const back = linkOn(link, { ...value(list), claim: { ...first, joined: 20 } })
    expect([back.feed, back.lost]).toEqual([[], 1])
    expect(back.rejoin?.log).toBe(link.battle.log)
    const other = linkOn(link, { ...value(list), claim: { ...first, tab: 'b' } })
    expect(other.lost).toBe(1)
  })

  // Scene: the add-on in tab A sent the game's pick, and the player closes A while the foe still
  // chooses. Tab B, in the battle since before A's join, takes over (J2) and writes the list it
  // heard, with a chat line after the request. The server holds the pick, but B's list carries no
  // `|sentchoice|`: only a reload's join brings one.
  it('loses no pick the closed tab sent when another tab takes over', () => {
    const game = battle()
    const rqid = String(game.live.p1.request?.rqid)
    const holder = { tab: 'a', joined: 20, press: 1 }
    const list = [`|init|battle\n${game.live.p1.log}`, lastRequest(game)]
    const fed = linkOn(NO_LINK, { ...value(list), claim: holder }).link
    const picked = chosen(fed, 1, 4, `move 1|${rqid}`)
    const sent = answerFor(picked, { version: RELAY_VERSION, press: 4 }).link
    const chat = [...list, '|\n|c|☆Carol|gl']
    const taken = linkOn(sent, { ...value(chat), claim: { ...holder, tab: 'b', joined: 10 } })
    expect([taken.feed, taken.lost]).toEqual([[], undefined])
    expect(taken.rejoin).toBeDefined()
    const back = linkOn(sent, { ...value(list), claim: { ...holder, tab: 'c', joined: 30 } })
    expect(back.lost).toBe(1)
  })

  // Scene: the add-on sent the game's first press as its fourth, then answers for it.
  it("maps the add-on's answers to the game's presses", () => {
    const link = chosen(fedAll(battle()), 1, 4, 'move 1|3')
    const late = answerFor(link, { version: RELAY_VERSION, press: 4, refused: 'late' })
    expect(late.answer).toEqual({ press: 1, refusal: 'late' })
    expect(answerFor(late.link, { version: RELAY_VERSION, press: 4 }).answer).toBeUndefined()
    expect(answerFor(link, { version: RELAY_VERSION, press: 5 }).answer).toBeUndefined()
    expect(answerFor(link, { version: RELAY_VERSION, press: 4 }).answer).toEqual({ press: 1 })
  })

  // Scene: a second Showdown tab follows another battle and writes its own list.
  it('follows one room', () => {
    const game = battle()
    const link = fedAll(game)
    const linked = linkOn(link, value(game.messages.p1, OTHER))
    expect(linked).toEqual({ link, feed: [], apart: true })
  })
})

// Scene: the player makes the battle private, which gives its room another ID, and public again.
describe('a battle whose room got another ID (#260)', () => {
  it('goes on with no rejoin, there and back', () => {
    const game = battle()
    const sent = () => [...game.messages.p1]
    let { link } = linkOn(NO_LINK, value(sent()))
    for (const room of [`${ROOM}-abc123pw`, ROOM]) {
      expect(linkOn(link, value(sent(), room))).toMatchObject({ feed: [] })
      const before = game.messages.p1.length
      play(game, 1)
      const linked = linkOn(link, value(sent(), room))
      expect(linked.apart).toBeUndefined()
      expect(linked.rejoin).toBeUndefined()
      expect(linked.feed).toEqual(game.messages.p1.slice(before))
      expect(linked.link.room).toBe(room)
      link = linked.link
    }
  })
})
