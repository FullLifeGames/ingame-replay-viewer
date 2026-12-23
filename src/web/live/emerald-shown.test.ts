// "What this battle does not show" on Emerald's live page (#231): the rows come with the part the
// game is about to play, so none stands for a line the game has not been handed.
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { NOT_SHOWN_WORDS } from '../not-shown-list'
import { atFirstMenu, emeraldPage, teams } from './emerald-testing'

/** The newest list the page got. */
const newest = <T>(lists: readonly T[]): T => {
  const last = lists.at(-1)
  if (last === undefined) throw new Error('the page got no list')
  return last
}

/** A foe of level 1 in front, which Alice's first move knocks out. */
const koGame = () =>
  new Gen9Game(
    { p1: teams().p1, p2: [setOf('Gengar', ['Splash'], 1), setOf('Snorlax', ['Splash'])] },
    'gen9ou',
  )

describe('the rows of a live battle', () => {
  it('come with the first part, and none before it', () => {
    const page = emeraldPage()
    page.live.picked(page.game.channel)
    page.feed()
    expect(page.listed).toEqual([])
    page.play('team 123', 'team 1')
    const rows = newest(page.listed)
    expect(rows.map(({ what }) => what)).toContain(NOT_SHOWN_WORDS.dropped.preview)
  })

  it('wait for the dump with the part they belong to', () => {
    const page = emeraldPage()
    page.play('team 123', 'team 1')
    expect(page.listed).toEqual([])
    page.live.picked(page.game.channel)
    expect(newest(page.listed).length).toBeGreaterThan(0)
  })

  it('grow with each part, the earlier ones unchanged', () => {
    const page = atFirstMenu()
    const first = newest(page.listed)
    page.picks('move', 0)
    page.play('move 1', 'move 1')
    const second = newest(page.listed)
    expect(second.length).toBeGreaterThan(first.length)
    expect(second.slice(0, first.length)).toEqual(first)
  })

  // Scene: Alice's move knocks the foe out. The lines of that turn reach her tab while Bob picks
  // his next Pokémon, and no part holds them yet.
  it('stay back while the foe decides, and come with the part that plays those lines', () => {
    const page = atFirstMenu(koGame())
    const first = newest(page.listed)
    const lines = () => page.battle.live.p1.log.split('\n').length
    const before = lines()
    page.picks('move', 0)
    expect(page.battle.offer('p1', 'move 1')).toBe(true)
    expect(page.battle.offer('p2', 'move 1')).toBe(true)
    page.feed()
    expect(lines()).toBeGreaterThan(before)
    expect(newest(page.listed)).toEqual(first)
    expect(page.battle.offer('p2', 'switch 2')).toBe(true)
    page.feed()
    const second = newest(page.listed)
    expect(second.length).toBeGreaterThan(first.length)
    expect(second.some(({ line }) => line > before)).toBe(true)
  })
})
