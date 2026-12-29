// The menus that Emerald's four places cannot show as Showdown asks them (#230): a Gen 9 custom
// game of @pkmn/sim feeds the page, as the add-on does.
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { moveOf } from '../../gen3/tables/lookup'
import { emeraldPage } from './emerald-testing'

/** The page at its first menu in a custom game where Alice's `front` knows `moves`. */
function facing(moves: readonly string[], level = 100) {
  const page = emeraldPage(
    new Gen9Game({
      p1: [setOf('Mewtwo', moves, level), setOf('Snorlax', ['Splash'])],
      p2: [setOf('Blissey', ['Splash']), setOf('Chansey', ['Splash'])],
    }),
  )
  page.live.picked(page.game.channel)
  page.play('team 12', 'team 12')
  page.opens(1)
  return page
}

/** The last instruction of the last part, which opens the menu. */
const menuOf = ({ game }: ReturnType<typeof facing>) => game.parts.at(-1)?.at(-1)

/** The first move place of that menu. */
function firstPlace(page: ReturnType<typeof facing>) {
  const menu = menuOf(page)
  return menu?.op === 'choose' ? menu.moves[0] : undefined
}

const placed = (name: string, pp: number, maxPp: number) => ({
  move: moveOf(name).number,
  pp,
  maxPp,
})

describe('a request with more than four moves (#230)', () => {
  const SIX = ['Hyper Beam', 'Outrage', 'Splash', 'Tackle', 'Psychic', 'Recover']
  const LINE = "Emerald shows 4 of Mewtwo's 6 moves. Pick another one in your Showdown tab."

  it('shows the first four and says so while the menu is open', () => {
    const page = facing(SIX)
    expect(menuOf(page)).toMatchObject({
      moves: SIX.slice(0, 4).map((name) => ({ move: moveOf(name).number })),
    })
    expect(page.said.at(-1)).toBe(LINE)
  })

  it('says so again for the menu that opens after a pick with no answer', () => {
    const page = facing(SIX)
    page.picks('bag')
    page.opens(2)
    expect(page.said.at(-1)).toBe(LINE)
  })
})

describe('a turn that repeats a move (#230)', () => {
  it('prints why before the menu of a recharge turn, with the PP that Showdown has', () => {
    const page = facing(['Hyper Beam', 'Splash'])
    page.picks('move', 0)
    page.play('move 1', 'move 1')
    expect(page.game.parts.at(-1)?.at(-2)).toMatchObject({
      op: 'print',
      text: expect.stringContaining('must recharge. Any move passes this turn.') as string,
    })
    expect(menuOf(page)).toMatchObject({ op: 'choose' })
    // The request of a recharge turn shows none: the log says that Hyper Beam spent one (#271).
    expect(firstPlace(page)).toEqual(placed('Hyper Beam', 7, 8))
  })

  it('shows a locked move with the PP last seen less one', () => {
    const page = facing(['Outrage', 'Splash'])
    page.picks('move', 0)
    page.play('move 1', 'move 1')
    expect(page.battle.live.p1.request).toMatchObject({ active: [{ trapped: true }] })
    expect(firstPlace(page)).toEqual(placed('Outrage', 15, 16))
  })

  // Scene: level 1 keeps Blissey standing through all eight of Fire Blast.
  it('shows a move at 0 PP, and a pick of it prints why it does not go out', () => {
    const page = facing(['Fire Blast', 'Splash'], 1)
    for (let turn = 0; turn < 8; turn++) page.play('move 1', 'move 1')
    expect(firstPlace(page)).toEqual(placed('Fire Blast', 0, 8))
    page.opens(9)
    page.picks('move', 0)
    expect(page.game.parts.at(-1)?.[0]).toMatchObject({
      op: 'print',
      text: expect.stringContaining('use that move') as string,
    })
    expect(page.chosen).toEqual([])
  })

  // Scene: the front's one move has no PP left, so Showdown asks for Struggle alone, with no PP.
  it('shows Struggle as 1 of 1 once no move has PP, and sends its pick', () => {
    const page = facing(['Fire Blast'], 1)
    for (let turn = 0; turn < 8; turn++) page.play('move 1', 'move 1')
    expect(page.battle.live.p1.request).toMatchObject({ active: [{ moves: [{ id: 'struggle' }] }] })
    page.opens(9)
    expect(menuOf(page)).toMatchObject({
      moves: [placed('Struggle', 1, 1), ...Array<unknown>(3).fill({ move: 0 })],
    })
    page.picks('move', 0)
    expect(page.chosen).toMatchObject([
      { choice: expect.stringMatching(/^move 1\|\d+$/) as string },
    ])
  })
})
