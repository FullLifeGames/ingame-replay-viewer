import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { SAID } from '../practice/live-said'
import { atFirstMenu, emeraldPage, reopened, ROOM } from './emerald-testing'
import { addonLine, EMERALD } from './emerald-words'

/** A battle in which Magikarp leads at level 1, so that it faints and Pawmot can revive it. */
const revivalGame = () => {
  const p1 = [setOf('Magikarp', ['Splash'], 1), setOf('Pawmot', ['Splash', 'Revival Blessing'])]
  const p2 = [setOf('Snorlax', ['Tackle'])]
  return new Gen9Game({ p1, p2 }, 'gen9ou')
}

/**
 * The page once Revival Blessing asks whom to revive: Magikarp fainted, Pawmot came in through the
 * Showdown tab, and the game's pick of Revival Blessing went out.
 */
function atRevival() {
  const page = atFirstMenu(revivalGame())
  page.play('move 1', 'move 1')
  page.play('switch 2')
  page.opens(3)
  page.picks('move', 1)
  const before = page.game.asked.length
  page.play('move 2', 'move 1')
  /** What the page asked of the game since. */
  const since = () => page.game.asked.slice(before)
  return { ...page, since }
}

// Scene: Showdown asks Pawmot's player for a fainted Pokémon, and Emerald opens the game's list for
// reviving. Magikarp is team index 0 and stands second in the request.
describe('Revival Blessing in live play (#231)', () => {
  it('plays the turn up to the revival and opens the list', () => {
    const { live, game, battle, since, said, opens, chosen } = atRevival()
    expect(battle.live.p1.request?.side?.pokemon[0]?.reviving).toBe(true)
    expect(since()).toEqual(['append'])
    expect(game.lastOps()).toEqual(['print', 'move', 'choose'])
    expect(game.parts.at(-1)?.at(-1)).toMatchObject({ menu: 'revive', order: [1, 0, 2, 3, 4, 5] })
    opens(4)
    expect(said.at(-1)).toBe(EMERALD.revive)
    expect(live.progress()).toMatchObject({ phase: 'menu', menu: 4 })
    expect(chosen).toHaveLength(1)
  })

  it('sends the pick made in the game as a switch and revives the Pokémon', () => {
    const { game, play, opens, picks, said, chosen, rqid } = atRevival()
    opens(4)
    picks('switch', 0)
    expect(chosen.at(-1)).toEqual({ press: 2, choice: `switch 2|${rqid()}` })
    play('switch 2')
    expect(game.lastOps().slice(0, 2)).toEqual(['maxHp', 'print'])
    expect(JSON.stringify(game.parts.at(-1)?.[1])).toContain(
      'was revived and is ready to fight again!',
    )
    expect(game.lastOps().at(-1)).toBe('choose')
    expect(said.at(-1)).toBe(EMERALD.playing)
  })

  it('closes the list after a pick in the Showdown tab', () => {
    const { live, game, play, opens, picks, since, chosen, rqid } = atRevival()
    opens(4)
    play('switch 2')
    live.tick()
    expect(since()).toEqual(['append', 'close 4', 'append'])
    expect(chosen).toHaveLength(1)
    opens(5)
    expect(live.progress()).toMatchObject({ phase: 'menu', menu: 5 })
    expect(game.lastOps().filter((op) => op === 'choose')).toHaveLength(1)
    picks('move', 0)
    expect(chosen.at(-1)).toEqual({ press: 2, choice: `move 1|${rqid()}` })
  })

  it.each([
    ['the add-on refuses', 'lost', SAID.lost],
    ['the add-on does not know', 'kind', addonLine('kind')],
  ])('opens the list again with its words when %s the pick', (_, refusal, line) => {
    const { live, game, opens, picks } = atRevival()
    opens(4)
    picks('switch', 0)
    live.answered(2, refusal)
    live.tick()
    expect(game.lastOps()).toEqual(['print', 'choose'])
    expect(game.parts.at(-1)).toEqual(reopened(line))
    expect(game.parts.at(-1)?.at(-1)).toMatchObject({ menu: 'revive' })
  })

  // Scene: the game's list only beeps at a Pokémon that has not fainted; the page holds the rule too.
  it('opens the list again for a Pokémon that has not fainted', () => {
    const { game, opens, picks, chosen } = atRevival()
    opens(4)
    picks('switch', 1)
    expect(chosen).toHaveLength(1)
    expect(game.parts.at(-1)).toEqual(reopened(SAID.reasons.able))
  })

  it('says that the Showdown tab chose first', () => {
    const { live, opens, picks, since, said } = atRevival()
    opens(4)
    picks('switch', 0)
    live.answered(2, 'late')
    expect(said.at(-1)).toBe(EMERALD.late)
    expect(since()).toEqual(['append'])
  })

  it('does not open the list twice when the request comes again', () => {
    const { live, battle, since, opens } = atRevival()
    opens(4)
    live.rejoin(ROOM, { ...battle.live.p1 })
    live.tick()
    expect(since()).toEqual(['append'])
  })

  // Scene: the dump was picked while Showdown waited for the revival.
  it('opens the list when the game starts during the revival', () => {
    const { live, game, play, opens, said } = emeraldPage(revivalGame())
    play('team 12', 'team 1')
    play('move 1', 'move 1')
    play('switch 2')
    play('move 2', 'move 1')
    live.picked(game.channel)
    expect(game.asked).toEqual(['start', 'append', 'append', 'append'])
    for (const menu of [1, 2, 3]) opens(menu)
    expect(game.asked.slice(4)).toEqual(['close 1', 'close 2', 'close 3'])
    opens(4)
    expect(said.at(-1)).toBe(EMERALD.revive)
    expect(live.progress()).toMatchObject({ phase: 'menu', menu: 4 })
  })
})
