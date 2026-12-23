// The status line once the page closes a menu that the battle left behind with no part to follow
// (#231): the player chose in the Showdown tab, and the foe still has a decision. The line that
// belonged to the menu goes with it.
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { atFirstMenu } from './emerald-testing'
import { EMERALD, moreMovesLine } from './emerald-words'

/** Hands both players' choices to the simulator, one after the other, and the page its messages. */
function chooses(page: ReturnType<typeof atFirstMenu>, p1: string, p2?: string) {
  expect(page.battle.offer('p1', p1)).toBe(true)
  if (p2 !== undefined) expect(page.battle.offer('p2', p2)).toBe(true)
  page.feed()
}

describe('a menu left behind while the foe decides (#231)', () => {
  // Scene: the faster Pawmot revives Magikarp by a pick in the tab, then the foe's U-turn asks
  // the foe whom to send in.
  it('takes "pick the Pokémon to revive" with it', () => {
    const page = atFirstMenu(
      new Gen9Game(
        {
          p1: [setOf('Magikarp', ['Splash'], 1), setOf('Pawmot', ['Splash', 'Revival Blessing'])],
          p2: [setOf('Snorlax', ['Tackle', 'U-turn']), setOf('Blissey', ['Splash'])],
        },
        'gen9ou',
      ),
    )
    page.play('move 1', 'move 1')
    page.play('switch 2')
    chooses(page, 'move 2', 'move 2')
    page.opens(4)
    expect(page.said.at(-1)).toBe(EMERALD.revive)
    const parts = page.game.parts.length
    chooses(page, 'switch 2')
    page.live.tick()
    expect(page.game.asked.at(-1)).toBe('close 4')
    expect(page.game.parts).toHaveLength(parts)
    expect(page.said.at(-1)).toBe(EMERALD.playing)
  })

  // Scene: a custom game's Mewtwo with five moves knocks the foe out by a pick in the tab.
  it('takes the line about more than four moves with it', () => {
    const five = ['Psystrike', 'Splash', 'Protect', 'Recover', 'Amnesia']
    const page = atFirstMenu(
      new Gen9Game({
        p1: [setOf('Mewtwo', five)],
        p2: [setOf('Gengar', ['Splash'], 1), setOf('Snorlax', ['Splash'])],
      }),
    )
    const line = moreMovesLine('Mewtwo', 4, 5)
    expect(page.said.at(-1)).toBe(line)
    chooses(page, 'move 1', 'move 1')
    page.live.tick()
    expect(page.game.asked.at(-1)).toBe('close 1')
    expect(page.said.at(-1)).toBe(EMERALD.playing)
  })
})
