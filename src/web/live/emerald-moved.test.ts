import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { RELAY_VERSION } from '../../live/relay'
import { linkOn, NO_LINK } from './link'
import { SAID } from '../practice/live-said'
import { atFirstMenu, emeraldPage, reopened, ROOM, teams } from './emerald-testing'
import { EMERALD } from './emerald-words'

const OFFLINE_LINE = 'Your Showdown tab is offline. Reconnect there, then pick again.'

describe('a choice made first in the Showdown tab (#193)', () => {
  it('closes the open menu and hands out nothing for it', () => {
    const { live, game, play, opens, picks, chosen } = atFirstMenu()
    play('move 2', 'move 1')
    play('move 2', 'move 1')
    expect(game.asked).toEqual(['start', 'close 1', 'append', 'append'])
    // The player's key was faster than the close word: the turn is over all the same.
    picks('move', 0)
    opens(2)
    live.tick()
    expect(game.asked.at(-1)).toBe('close 2')
    game.ends('closed')
    live.tick()
    opens(3)
    play('move 2', 'move 1')
    expect(game.asked.filter((asked) => asked.startsWith('close'))).toEqual([
      'close 1',
      'close 2',
      'close 3',
    ])
    expect(chosen).toEqual([])
  })

  // Scene: the Showdown tab and the game both answered turn 1, the tab first.
  it('says so when the game’s pick came late, and waits for the next menu', () => {
    const { live, game, picks, play, said: lines } = atFirstMenu()
    picks('move', 1)
    live.answered(1, 'late')
    live.tick()
    expect(lines.at(-1)).toBe(EMERALD.late)
    expect(game.asked).toEqual(['start'])
    play('move 1', 'move 1')
    expect(game.lastOps().at(-1)).toBe('choose')
    expect(lines.at(-1)).toBe(EMERALD.playing)
  })

  // Scene: the timer is on, so the Showdown tab's next message keeps the request as it was.
  it('opens no old menu after a late pick, only the next request’s', () => {
    const { live, game, picks, play } = atFirstMenu()
    picks('move', 1)
    live.answered(1, 'late')
    live.tick()
    live.receive(ROOM, '|inactive|Alice has 60 seconds left.')
    live.receive(ROOM, '|c|☆Bob|gl')
    live.tick()
    expect(game.asked).toEqual(['start'])
    play('move 1', 'move 1')
    expect(game.asked).toEqual(['start', 'append'])
  })

  // Scene: the page is in a hidden tab, so no frame runs while the battle plays on.
  it('takes every part while no frame runs', () => {
    const { game, play } = atFirstMenu()
    for (const turn of ['move 2', 'move 1', 'move 2']) play(turn, 'move 1')
    expect(game.parts).toHaveLength(4)
  })

  // Scene: the foe has to replace a fainted Pokémon, and Alice waits: her menu closes at the log.
  it('closes a menu whose battle goes on without a new menu', () => {
    const page = atFirstMenu(new Gen9Game({ ...teams(), p2: teams().p2.toReversed() }))
    page.play('move 1', 'move 1')
    expect(page.game.asked).toEqual(['start', 'close 1', 'append'])
    expect(page.game.lastOps().at(-1)).toBe('partEnd')
  })
})

describe('a Showdown tab that comes back (#193)', () => {
  // Scene: two Showdown tabs show the battle. The one that writes closes at the open menu, and the
  // other one takes over under its own claim, with the messages it got itself.
  it('plays on through the link when another tab takes over', () => {
    const { live, battle, game, picks, rqid, chosen } = atFirstMenu()
    const { messages } = battle
    const [preview = '', , leads = '', request = ''] = messages.p1
    const rejoined = [`${preview}\n${leads}`, request]
    const value = { version: RELAY_VERSION, room: ROOM, state: 'playing' } as const
    const first = {
      ...value,
      messages: [...messages.p1],
      claim: { tab: 'one', joined: 2, press: 1 },
    }
    const other = { messages: rejoined, claim: { tab: 'two', joined: 1, press: 1 } }
    const played = linkOn(NO_LINK, first).link
    const closed = linkOn(played, { ...first, state: 'closed' })
    const taken = linkOn(closed.link, { ...value, ...other })
    expect(taken.rejoin).toBeDefined()
    for (const linked of [closed, taken]) {
      for (const text of linked.feed) live.receive(ROOM, text)
      if (linked.rejoin !== undefined) live.rejoin(ROOM, linked.rejoin)
    }
    expect(game.asked).toEqual(['start'])
    picks('move', 1)
    expect(chosen).toEqual([{ press: 1, choice: `move 2|${rqid()}` }])
  })

  // Scene: the writing tab closed at an open menu, and the other tab took over with the same battle.
  it('keeps the open menu when the battle is the one it played', () => {
    const { live, battle, game, picks, rqid, chosen } = atFirstMenu()
    live.rejoin(ROOM, { ...battle.live.p1 })
    live.tick()
    expect(game.asked).toEqual(['start'])
    picks('move', 1)
    expect(chosen).toEqual([{ press: 1, choice: `move 2|${rqid()}` }])
  })

  // Scene: the join came alone, and the request the menu stood on follows in a message of its own.
  it('opens the menu again when the request comes back', () => {
    const { live, battle, game, opens, picks, chosen } = atFirstMenu()
    live.rejoin(ROOM, { ...battle.live.p1, request: undefined })
    expect(game.asked.at(-1)).toBe('close 1')
    live.receive(ROOM, battle.messages.p1.at(-1) ?? '')
    expect(game.asked.at(-1)).toBe('append')
    expect(game.lastOps()).toEqual(['choose'])
    opens(2)
    picks('move', 0)
    expect(chosen).toHaveLength(1)
  })

  it('goes on from the log it played', () => {
    const { live, battle, game } = atFirstMenu()
    battle.choose('move 2', 'move 1')
    live.rejoin(ROOM, { ...battle.live.p1 })
    expect(game.asked).toEqual(['start', 'append', 'close 1'])
  })

  // Scene: the Showdown tab sent no command for the game's pick, and the turn was played from
  // there before the page heard of it. The reason belongs to a turn that is over.
  it('drops the reason of a refused pick once the battle moved on', () => {
    const { live, battle, game, picks } = atFirstMenu()
    picks('move', 1)
    live.answered(1, 'no-battle')
    battle.choose('move 2', 'move 1')
    live.rejoin(ROOM, { ...battle.live.p1 })
    expect(game.lastOps().at(-1)).toBe('choose')
    expect(game.parts.at(-1)).not.toContainEqual(reopened(SAID.refusals['no-battle'])[0])
  })

  it('drops the reason of a pick refused between a turn and its request', () => {
    const { live, battle, game, picks } = atFirstMenu()
    const before = battle.messages.p1.length
    picks('move', 1)
    battle.choose('move 2', 'move 1')
    const [turn = '', request = ''] = battle.messages.p1.slice(before)
    live.receive(ROOM, turn)
    live.answered(1, 'no-battle')
    live.receive(ROOM, request)
    expect(game.lastOps().at(-1)).toBe('choose')
    expect(game.parts.at(-1)).not.toContainEqual(reopened(SAID.refusals['no-battle'])[0])
  })

  it('opens the menu again for a pick the closed tab never sent', () => {
    const { live, battle, game, picks } = atFirstMenu()
    picks('move', 1)
    live.rejoin(ROOM, { ...battle.live.p1 })
    live.answered(1, 'lost')
    live.tick()
    expect(game.parts.at(-1)).toEqual(reopened(SAID.lost))
  })

  // Scene: the Showdown tab lost its connection and sent nothing.
  it('opens the menu again and says why for a pick the offline Showdown tab refused', () => {
    const { live, game, picks, opens, chosen } = atFirstMenu()
    picks('move', 1)
    live.answered(1, 'offline')
    live.tick()
    expect(game.parts.at(-1)).toEqual(reopened(OFFLINE_LINE))
    opens(2)
    picks('move', 1)
    expect(chosen).toHaveLength(2)
  })

  // Scene: the server asks the same decision anew, under a new ID.
  it('keeps the open menu for a new request that asks the same', () => {
    const { live, battle, game, picks, rqid, chosen } = atFirstMenu()
    const request = battle.messages.p1.at(-1) ?? ''
    live.receive(ROOM, request.replace(`"rqid":${rqid()}`, '"rqid":99'))
    expect(game.asked).toEqual(['start'])
    picks('move', 1)
    expect(chosen[0]?.choice).toBe('move 2|99')
  })

  // Scene: the late pick's request stays open, as after a reload the tab had not finished.
  it('opens the menu again when a late pick’s request is still open', () => {
    const { live, battle, game, picks } = atFirstMenu()
    picks('move', 1)
    live.answered(1, 'late')
    live.receive(ROOM, battle.messages.p1.at(-1) ?? '')
    expect(game.lastOps()).toEqual(['choose'])
  })
})

describe('a message that the page cannot read (#251)', () => {
  // Scene: a server sends a double's request with nobody at the right place, which the protocol
  // library fails on.
  it('stops with a sentence of the page, and hands out nothing after it', () => {
    const { live, battle, game, picks, chosen, said: lines } = atFirstMenu()
    const text = (battle.messages.p1.at(-1) ?? '').replace(
      '"active":[',
      '"active":[null,null,null,',
    )
    live.receive(ROOM, text)
    expect(lines.at(-1)).toBe(
      'Emerald stopped following this battle. It cannot read what Showdown sent. Finish it in your Showdown tab.',
    )
    expect(live.progress()).toEqual({ phase: 'stopped', stopped: lines.at(-1) })
    live.tick()
    expect(game.asked).toEqual(['start', 'close 1'])
    picks('move', 1)
    expect(chosen).toEqual([])
  })
})

describe('the end of live play (#193)', () => {
  it('stops by name when the log changes what the game played', () => {
    const { live, battle, game, play, opens, picks, chosen, said: lines } = atFirstMenu()
    play('move 2', 'move 1')
    opens(2)
    const { log, ...rest } = battle.live.p1
    live.rejoin(ROOM, {
      ...rest,
      log: log.replace('|move|p1a: Mewtwo|Splash', '|move|p1a: Mewtwo|Psystrike'),
      request: { ...rest.request, rqid: 99 } as typeof rest.request,
    })
    expect(lines.at(-1)).toMatch(/^Emerald stopped following this battle\. The log changed/)
    expect(live.progress()).toEqual({ phase: 'stopped', stopped: lines.at(-1) })
    expect(game.asked.at(-1)).toBe('close 2')
    picks('move', 1)
    live.answered(1, 'kind')
    live.receive(ROOM, '|\n|t:|1\n|turn|3')
    live.tick()
    expect(chosen).toEqual([])
    expect(game.parts).toHaveLength(2)
  })

  // Scene: the replay slot has no room for the next part.
  it('stops when the game takes no more parts', () => {
    const page = emeraldPage()
    const full = () => {
      throw new Error('The slot is full.')
    }
    page.live.picked({ ...page.game.channel, append: full })
    page.play('team 123', 'team 1')
    page.play('move 2', 'move 1')
    expect(page.said.at(-1)).toContain('The slot is full.')
  })

  // Scene: Mewtwo's Psystrike ends the battle against Bob's one Gengar of level 1.
  it('appends END at the win and says that the battle is over once the game played it', () => {
    const page = atFirstMenu(
      new Gen9Game({ ...teams(), p2: [setOf('Gengar', ['Splash'], 1)] }, 'gen9ou'),
    )
    page.picks('move', 0)
    page.play('move 1', 'move 1')
    expect(page.game.lastOps().at(-1)).toBe('end')
    expect(page.game.lastOps()).not.toContain('choose')
    // The game plays the KO first.
    expect(page.said.at(-1)).toBe(EMERALD.playing)
    expect(page.live.progress()).toEqual({ phase: 'playing' })
    // All but the END.
    page.game.plays(page.game.parts.flat().length - 1)
    page.live.tick()
    expect(page.said.at(-1)).toBe(EMERALD.playing)
    page.game.plays()
    page.live.tick()
    expect(page.said.at(-1)).toBe(EMERALD.ended)
    page.game.finishes()
    expect(page.live.progress()).toEqual({ phase: 'ended' })
  })
})
