// The add-on tells the page in its frame that the battle ended (#260): a page that still asks for
// its game file has not joined, so nothing of the battle reaches it.
import { describe, expect, it } from 'vitest'

import { battle, playing, tab } from './room-view-testing'
import { ROOM } from './testing'

const ends = ({ words }: { words: readonly string[] }) => words.filter((word) => word === 'ended')

describe('the word that the battle ended', () => {
  // Scene: the other player forfeits at Team Preview while you still look for your game file.
  it('goes to the page once', () => {
    const { frame, follow, look } = playing()
    look()
    expect(ends(frame)).toEqual([])
    follow(battle(0, { ended: true }))
    look()
    look()
    expect(ends(frame)).toEqual(['ended'])
  })

  it('goes again to a page that answers after it', () => {
    const showdown = tab(battle())
    showdown.see(ROOM)
    showdown.press()
    showdown.follow(battle(0, { ended: true }))
    const [frame] = showdown.frames
    if (frame === undefined) throw new Error('no frame came')
    const before = ends(frame).length
    frame.heard.answered()
    expect(ends(frame)).toHaveLength(before + 1)
  })
})
