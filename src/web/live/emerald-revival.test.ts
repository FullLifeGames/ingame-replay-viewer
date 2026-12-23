import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { atFirstMenu, emeraldPage, ROOM } from './emerald-testing'
import { EMERALD } from './emerald-words'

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

// Scene: Showdown asks Pawmot's player for a fainted Pokémon, which Emerald's list cannot give.
describe('Revival Blessing in live play (#193)', () => {
  it('opens no menu and sends the player to the Showdown tab', () => {
    const { live, battle, since, said, chosen } = atRevival()
    const { request } = battle.live.p1
    expect(request?.requestType).toBe('switch')
    expect(request?.side?.pokemon[0]?.reviving).toBe(true)
    live.tick()
    expect(since()).toEqual([])
    expect(said.at(-1)).toBe(EMERALD.revive)
    expect(live.progress()).toEqual({ phase: 'playing' })
    expect(chosen).toHaveLength(1)
  })

  it('opens the next turn’s menu after the pick in the Showdown tab', () => {
    const { live, game, play, opens, picks, since, said, chosen, rqid } = atRevival()
    play('switch 2')
    expect(since()).toEqual(['append'])
    expect(game.lastOps().at(-1)).toBe('choose')
    expect(game.lastOps().filter((op) => op === 'choose')).toHaveLength(1)
    // The part opens with the turn up to the revival, which no part could bring before.
    expect(game.lastOps().slice(0, 4)).toEqual(['print', 'move', 'maxHp', 'print'])
    expect(JSON.stringify(game.parts.at(-1)?.[3])).toContain('HP was restored')
    expect(said.at(-1)).toBe(EMERALD.playing)
    opens(4)
    expect(live.progress()).toMatchObject({ phase: 'menu', menu: 4 })
    picks('move', 0)
    expect(chosen.at(-1)).toEqual({ press: 2, choice: `move 1|${rqid()}` })
  })

  it('opens none after a refusal or another tab’s take-over', () => {
    const { live, battle, since, said } = atRevival()
    live.answered(1, 'late')
    expect(said.at(-1)).toBe(EMERALD.revive)
    live.answered(1, 'kind')
    live.receive(
      ROOM,
      "|error|[Invalid choice] Can't switch: You have to pass to a fainted Pokémon",
    )
    live.tick()
    live.rejoin(ROOM, { ...battle.live.p1 })
    live.tick()
    expect(since()).toEqual([])
    expect(said.at(-1)).toBe(EMERALD.revive)
  })

  // Scene: the dump was picked while Showdown waited for the revival.
  it('says so when the game starts during the revival', () => {
    const { live, game, play, opens, said } = emeraldPage(revivalGame())
    play('team 12', 'team 1')
    play('move 1', 'move 1')
    play('switch 2')
    play('move 2', 'move 1')
    live.picked(game.channel)
    expect(game.asked).toEqual(['start', 'append', 'append'])
    expect(said.at(-1)).toBe(EMERALD.revive)
    for (const menu of [1, 2, 3]) opens(menu)
    expect(game.asked.slice(3)).toEqual(['close 1', 'close 2', 'close 3'])
    expect(said.at(-1)).toBe(EMERALD.revive)
  })
})
