// The line of Emerald's page after a pick went to Showdown (#230), until the game goes on.
import { describe, expect, it } from 'vitest'

import { SAID, SENT_LINE } from '../practice/live-said'
import { atFirstMenu, ROOM } from './emerald-testing'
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
