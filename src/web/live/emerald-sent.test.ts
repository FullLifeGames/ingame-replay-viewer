// The line of Emerald's page after a pick went to Showdown (#230), until the game goes on.
import { describe, expect, it } from 'vitest'

import { OWN_LINE, SAID, SENT_LINE } from '../practice/live-said'
import { atFirstMenu, emeraldPage, ROOM } from './emerald-testing'
import { EMERALD } from './emerald-words'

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
  const open = (page: ReturnType<typeof atFirstMenu>) => Number(page.rqid())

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
