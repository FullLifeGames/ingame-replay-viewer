// The line of Emerald's page after a pick went to Showdown (#230), until the game goes on.
import { describe, expect, it } from 'vitest'

import { OWN_LINE, SAID, SENT_LINE, UNDONE_LINE } from '../practice/live-said'
import { atFirstMenu, emeraldPage, ROOM } from './emerald-testing'
import { EMERALD } from './emerald-words'
import { fakeTab } from './join-testing'

const open = (page: ReturnType<typeof atFirstMenu>) => Number(page.rqid())

describe('the line after a pick went to Showdown (#230)', () => {
  it('stands after the answer and goes at the next part', () => {
    const page = atFirstMenu()
    page.picks('move', 1)
    page.live.answered(1)
    page.live.tick()
    expect(page.said.at(-1)).toBe(SENT_LINE)
    page.play('move 2', 'move 1')
    expect(page.said.at(-1)).toBe(EMERALD.playing)
  })

  // Scene: the turn was through before the page heard the add-on's answer.
  it('does not come back once the battle asks the next thing', () => {
    const page = atFirstMenu()
    page.picks('move', 1)
    page.play('move 2', 'move 1')
    page.live.answered(1)
    expect(page.said).not.toContain(SENT_LINE)
  })

  it.each(['kind', 'late'])('never stands for a pick the add-on refused as %s', (refusal) => {
    const page = atFirstMenu()
    page.picks('move', 1)
    page.live.answered(1, refusal)
    page.live.tick()
    expect(page.said).not.toContain(SENT_LINE)
  })

  // Scene: Showdown refuses a pick the add-on sent, and its new request is still to come.
  it('goes when Showdown refuses the pick', () => {
    const page = atFirstMenu()
    page.picks('switch', 1)
    page.live.answered(1)
    page.live.receive(
      ROOM,
      "|error|[Unavailable choice] Can't switch: The active Pokémon is trapped",
    )
    expect(page.said.at(-1)).toBe(EMERALD.playing)
    expect(page.said.at(-1)).not.toBe(SAID.lost)
  })
})

// Scene: the player clicks a move among Showdown's own buttons while Emerald asks (#247).
describe('the line after a pick on Showdown', () => {
  it('stands while the menu stays open, and goes with Cancel', () => {
    const page = atFirstMenu()
    const before = page.said.at(-1)
    const asked = page.game.asked.length
    page.live.own(open(page))
    page.live.tick()
    expect(page.said.at(-1)).toBe(OWN_LINE)
    expect(page.game.asked).toHaveLength(asked)
    expect(page.live.progress().phase).toBe('menu')
    page.live.own(undefined)
    expect(page.said.at(-1)).toBe(before)
  })

  it('gives way to the line of the game’s own pick', () => {
    const page = atFirstMenu()
    page.live.own(open(page))
    page.picks('move', 1)
    expect(page.chosen).toHaveLength(1)
    page.live.own(undefined)
    page.live.answered(1)
    expect(page.said.at(-1)).toBe(SENT_LINE)
    page.live.own(open(page))
    expect(page.said.at(-1)).toBe(SENT_LINE)
  })

  // Scene: the game sent its pick, so its menu is gone, and the player clicks another move on
  // Showdown, where Cancel then stands.
  it('keeps the sent line under another pick there, and asks there again after its Cancel', () => {
    const page = atFirstMenu()
    page.picks('move', 1)
    page.live.answered(1)
    page.live.own(open(page))
    page.live.tick()
    expect(page.said.at(-1)).toBe(SENT_LINE)
    page.live.own(undefined)
    page.live.undone(open(page))
    page.live.tick()
    expect(page.said.at(-1)).toBe(UNDONE_LINE)
  })

  // Scene: the player is faster than the game, whose menu opens only after the click.
  it('stays when the menu opens after it, and goes with the turn', () => {
    const page = emeraldPage()
    page.live.picked(page.game.channel)
    page.play('team 123', 'team 1')
    page.live.own(open(page))
    page.opens(1)
    expect(page.said.at(-1)).toBe(OWN_LINE)
    page.play('move 2', 'move 1')
    expect(page.said.at(-1)).toBe(EMERALD.playing)
  })

  it('says nothing before the game started, or for another request', () => {
    const page = emeraldPage()
    page.play('team 123', 'team 1')
    page.live.own(open(page))
    expect(page.said).not.toContain(OWN_LINE)
    const playing = atFirstMenu()
    playing.live.own(open(playing) + 1)
    expect(playing.said).not.toContain(OWN_LINE)
  })
})

// Scene: the player picked in the game and then pressed Cancel among Showdown's buttons (#260). The
// game's menu is closed, so the next pick is made there.
describe('the line after a Cancel on Showdown', () => {
  /** The page whose pick went out, answered or not. */
  function sent(answered = true) {
    const page = atFirstMenu()
    page.picks('move', 1)
    if (answered) page.live.answered(1)
    page.live.tick()
    return page
  }

  it('says where to pick again, and a refused Cancel brings the sent line back', () => {
    const page = sent()
    const asked = page.game.asked.length
    page.live.undone(open(page))
    page.live.undone(open(page))
    page.live.tick()
    expect(page.said.at(-1)).toBe(UNDONE_LINE)
    expect(page.game.asked).toHaveLength(asked)
    page.live.undone(undefined)
    expect(page.said.at(-1)).toBe(SENT_LINE)
  })

  // Scene: the Cancel and the add-on's answer arrive in one look.
  it('stays when the add-on answers after it', () => {
    const page = sent(false)
    const before = page.said.at(-1)
    page.live.undone(open(page))
    page.live.undone(undefined)
    expect(page.said.at(-1)).toBe(before)
    page.live.undone(open(page))
    page.live.answered(1)
    expect(page.said.at(-1)).toBe(UNDONE_LINE)
    page.live.undone(undefined)
    expect(page.said.at(-1)).toBe(SENT_LINE)
  })

  it('gives way to the turn of a new pick there', () => {
    const page = sent()
    page.live.undone(open(page))
    page.play('move 2', 'move 1')
    page.live.undone(undefined)
    expect(page.said.at(-1)).toBe(EMERALD.playing)
  })

  it('goes when Showdown refuses the pick', () => {
    const page = atFirstMenu()
    page.picks('switch', 1)
    page.live.answered(1)
    page.live.undone(open(page))
    page.live.receive(
      ROOM,
      "|error|[Unavailable choice] Can't switch: The active Pokémon is trapped",
    )
    page.live.undone(undefined)
    expect(page.said.at(-1)).toBe(EMERALD.playing)
  })

  // Scene: the player takes back a pick made on Showdown, while the game's menu is still open.
  it('says nothing without a pick of the game, or for another request', () => {
    const page = atFirstMenu()
    page.live.undone(open(page))
    page.live.undone(open(page) + 1)
    page.picks('move', 1)
    page.live.undone(open(page) + 1)
    expect(page.said).not.toContain(UNDONE_LINE)
  })
})

it('keeps the line after a Cancel while the Showdown tab cannot say so (#260)', () => {
  const page = emeraldPage()
  page.live.picked(page.game.channel)
  const tab = fakeTab(page.live, ROOM)
  page.battle.choose('team 123', 'team 1')
  const messages = page.battle.messages.p1
  tab.write({ messages })
  page.opens(1)
  page.picks('move', 1)
  const [choice] = page.chosen
  if (choice === undefined) throw new Error('no pick')
  tab.sends(choice)
  const undone = Number(page.rqid())
  tab.write({ messages, undone })
  expect(page.said.at(-1)).toBe(UNDONE_LINE)
  tab.write({ messages, state: 'closed' })
  expect(page.said.at(-1)).toBe(UNDONE_LINE)
  // Another tab of the battle takes over, which heard no Cancel.
  const claim = { tab: 'second', joined: 1, press: 1 }
  tab.write({ messages, state: 'playing', claim })
  expect(page.said.at(-1)).toBe(UNDONE_LINE)
  tab.write({ messages, claim, own: undone })
  expect(page.said.at(-1)).toBe(SENT_LINE)
})
