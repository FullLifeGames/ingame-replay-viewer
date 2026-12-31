// A Gen 5 Random Battle on the live page (#269): it starts at the first request, and each new foe is
// written over its placeholder before any command that sends it in, whichever run holds the command.
import { describe, expect, it, vi } from 'vitest'

import type { scenerySteps } from '../../gen5/scenery'
import { PICK_WAITS } from '../practice/live-said'
import {
  atRandomMenu,
  faultsOf,
  joinedBy,
  moveWord,
  placeOf,
  RANDOM_ROOM,
  randomPage,
  type RandomPage,
  timeline,
} from './live-joins-testing'
import { AT_MENU, BEACH, CHANGE } from './live-scenery-testing'
import { planNames as names } from './live-testing'

vi.mock('../../gen5/scenery', async (original) => {
  const scenery = await original<{ scenerySteps: typeof scenerySteps }>()
  return { ...scenery, scenerySteps: vi.fn(scenery.scenerySteps) }
})

/** The steps of the latest run. */
const last = ({ plans }: Pick<RandomPage, 'plans'>) => names(plans.at(-1))
/** The place of the step `joins` in the latest run, and of its first block. */
const places = (page: Pick<RandomPage, 'plans'>) => {
  const steps = last(page)
  return [steps.indexOf('write joins'), steps.findIndex((name) => /^write b\d/.test(name))]
}
/** The start slots written by each run that writes any. */
const joinsOf = ({ plans }: Pick<RandomPage, 'plans'>) =>
  plans.map(joinedBy).filter((slots) => slots.length > 0)

/** The page once the foe's lead fainted: Thunderbolt hits the Pelipper that leads. */
async function afterKo() {
  const page = await atRandomMenu(['pelipper', 'golem', 'jellicent', 'rotom'])
  for (let turn = 0; turn < 6 && page.game.live.p1.request?.requestType === 'move'; turn += 1) {
    page.both('move thunderbolt', 'move 2')
    page.settle()
  }
  expect(page.game.live.p1.request?.requestType).toBe('wait')
  return page
}

describe('the start of a Random Battle', () => {
  it('comes with the first request, and no Team Preview before it', async () => {
    const page = await randomPage()
    page.feed()
    expect(page.game.messages.p1.join('\n')).not.toContain('"teamPreview"')
    expect(page.live.progress()).toMatchObject({ phase: 'waiting', builds: 1 })
    page.live.picked(() => undefined)
    expect(page.live.progress().phase).toBe('entry')
    page.end()
    page.atPick()
    expect(page.live.progress()).toMatchObject({ phase: 'menu', menu: 'turn' })
    expect(joinsOf(page)).toEqual([])
  })
})

describe('a foe that shows for the first time', () => {
  // Scene: the player picks Roar in the game, and it drags out a foe.
  it('is written at the head of the round that sends it in', async () => {
    const page = await atRandomMenu()
    page.pick(moveWord('Roar'))
    expect(page.live.choices()).toHaveLength(1)
    page.both('move roar', 'move 1')
    expect(places(page)).toEqual([0, 1])
    expect(joinsOf(page)).toEqual([[1]])
    page.settle()
    expect(page.live.progress()).toMatchObject({ phase: 'menu', menu: 'turn' })
    page.both('move rest', 'move 1')
    page.settle()
    expect(joinsOf(page)).toEqual([[1]])
    expect(timeline(page)).toEqual(['join 1', 'in 1'])
  })

  // Scene: a Zoroark comes in as the Golem behind it, and Rapid Spin ends the disguise.
  it('is written with a second one of the same message', async () => {
    const page = await atRandomMenu(['unfezant', 'zoroark', 'golem'])
    page.both('move rapidspin', 'switch 2')
    page.settle()
    expect(joinsOf(page)).toEqual([[1, 2]])
    expect(timeline(page)).toEqual(['join 1', 'join 2', 'in 1'])
  })

  it('is not written again when it comes back', async () => {
    const page = await atRandomMenu()
    page.both('move rest', 'switch 2')
    page.settle()
    page.both('move rest', `switch ${placeOf(page, 'Unfezant')}`)
    page.settle()
    page.both('move rest', `switch ${placeOf(page, 'Pelipper')}`)
    page.settle()
    expect(joinsOf(page)).toEqual([[1]])
    expect(timeline(page)).toEqual(['join 1', 'in 1', 'in 0', 'in 1'])
  })
})

describe('a foe that shows where the turn stops halfway', () => {
  // Scene: the foe picks its next one while the player waits.
  it('is written after a knock-out, and the line goes and comes as in any battle', async () => {
    const page = await afterKo()
    expect(page.line()).toBe(PICK_WAITS)
    page.both(undefined, `switch ${placeOf(page, 'Golem')}`)
    expect(page.line()).toBe('')
    expect(places(page)).toEqual([0, 1])
    page.settle()
    expect(timeline(page)).toEqual(['join 1', 'in 1'])
  })

  // Scene: the player's Raikou faints with a foe's new Pokémon in front, so the player picks the
  // next one before the turn ends.
  it('is written once where the player has to pick in between', async () => {
    const page = await atRandomMenu(['unfezant', 'golem', 'jellicent', 'rotom'])
    page.both('move rapidspin', 'switch 2')
    page.settle()
    for (let turn = 0; turn < 8 && page.game.live.p1.request?.requestType === 'move'; turn += 1) {
      page.both('move rapidspin', 'move earthquake')
      page.settle()
    }
    expect(page.live.progress()).toMatchObject({ phase: 'menu', menu: 'fainted' })
    page.both('switch 2', undefined)
    page.settle()
    expect(joinsOf(page)).toEqual([[1]])
    expect(faultsOf(timeline(page), [0])).toEqual([])
  })
})

/** The page that got its file at turn 3, where Unfezant and three more foes have shown. */
async function enteredLate() {
  const page = await randomPage()
  page.feed()
  page.both('move rest', 'switch 2')
  page.both('move rest', `switch ${placeOf(page, 'Jellicent')}`)
  page.both('move rest', `switch ${placeOf(page, 'Rotom-Wash')}`)
  page.live.picked(() => undefined)
  expect(page.live.progress()).toMatchObject({ phase: 'entry', going: 4 })
  return page
}

// Scene: the trial's third run, whose jump sent a placeholder out.
describe('a late start', () => {
  it('writes none of the foes that the entry’s party holds', async () => {
    const page = await enteredLate()
    page.settle()
    expect(page.live.progress().phase).toBe('menu')
    expect(timeline(page)).toEqual(['skip in 1', 'skip in 2', 'skip in 3'])
  })

  it('writes one that shows during the boot before the jump’s first command', async () => {
    const page = await enteredLate()
    page.both('move rest', `switch ${placeOf(page, 'Ditto')}`)
    page.end()
    expect(last(page)).toContain('write close')
    expect(joinedBy(page.plans.at(-1))).toEqual([])
    page.end()
    expect(last(page).slice(0, 2)).toEqual(['write joins', 'until guard'])
    expect(last(page)).toContain('write j1')
    page.settle()
    page.both('move rest', `switch ${placeOf(page, 'Golem')}`)
    page.settle()
    expect(joinsOf(page)).toEqual([[4], [5]])
    const steps = timeline(page)
    expect(steps).toEqual([
      ...['join 4', 'skip in 1', 'skip in 2', 'skip in 3', 'skip in 4'],
      ...['join 5', 'in 5'],
    ])
    expect(faultsOf(steps, [0, 1, 2, 3])).toEqual([])
  })

  // Scene: the page heard turn 1 alone before its game started, so it has no turn to go to.
  it('writes one that shows during the boot of a battle at turn 1', async () => {
    const page = await randomPage()
    page.feed()
    page.live.picked(() => undefined)
    page.both('move rest', 'switch 2')
    page.end()
    page.end()
    expect(places(page)).toEqual([0, 1])
    page.settle()
    expect(timeline(page)).toEqual(['join 1', 'in 1'])
  })

  // Scene: the Showdown tab reloads at turn 3 and sends the whole battle again.
  it('holds the foes of a reloaded tab, and writes the next one', async () => {
    const page = await randomPage()
    page.picks('move rest', 'switch 2')
    page.picks('move rest', 'switch 3')
    const news = () => {
      page.live.rejoin(RANDOM_ROOM, page.game.live.p1)
    }
    news()
    page.live.picked(() => undefined)
    page.picks('move rest', `switch ${placeOf(page, 'Rotom-Wash')}`)
    news()
    page.settle()
    expect(timeline(page)).toEqual(['join 3', 'skip in 1', 'skip in 2', 'skip in 3'])
  })
})

describe('a round that a foe joins with', () => {
  // Scene: the Showdown tab answers the next turn while the blocks still play.
  it('writes it where the battle outruns the round', async () => {
    const page = await atRandomMenu()
    page.both('move rest', 'switch 2')
    page.end()
    expect(places(page)).toEqual([0, 1])
    page.both('move rest', `switch ${placeOf(page, 'Jellicent')}`)
    page.atPick()
    expect(last(page)).toContain('write close')
    expect(joinedBy(page.plans.at(-1))).toEqual([])
    page.end()
    expect(places(page)).toEqual([0, 1])
    page.settle()
    expect(joinsOf(page)).toEqual([[1], [2]])
    expect(timeline(page)).toEqual(['join 1', 'in 1', 'join 2', 'in 2'])
  })

  // Scene: two turns come while the first menu closes, each with a new foe.
  it('writes the foes of two messages at once', async () => {
    const page = await atRandomMenu()
    page.both('move rest', 'switch 2')
    page.both('move rest', `switch ${placeOf(page, 'Jellicent')}`)
    page.settle()
    expect(joinsOf(page)).toEqual([[1, 2]])
    expect(timeline(page)).toEqual(['join 1', 'join 2', 'in 1', 'in 2'])
  })

  // Scene: the player's pick in the game came too late while the scenery changed, so the next round
  // prints that first.
  it('writes it ahead of the page’s own line, and once where a pick has no answer', async () => {
    const page = await atRandomMenu()
    page.pick(moveWord('Rest'))
    page.live.scenery.choose(BEACH)
    page.live.answered(1, 'late')
    page.both('move rest', 'switch 2')
    page.end()
    expect(last(page).slice(0, 2)).toEqual(['write joins', 'until refused1-box'])
    expect(places(page)[1]).toBeGreaterThan(1)
    page.atPick()
    page.pick(9 * 2 ** 10)
    expect(last(page)).toContain('write menu-turn')
    expect(joinsOf(page)).toEqual([[1]])
    expect(faultsOf(timeline(page), [0])).toEqual([])
  })
})

describe('a change of the scenery while a foe is due', () => {
  // Scene: the player chooses while a turn plays, and the next turn's foe comes meanwhile.
  it('goes first, and the foe is written before its block', async () => {
    const page = await afterKo()
    page.live.scenery.choose(BEACH)
    expect(last(page)).toEqual(CHANGE)
    page.both(undefined, `switch ${placeOf(page, 'Golem')}`)
    expect(last(page)).toEqual(CHANGE)
    page.end()
    expect(places(page)).toEqual([0, 1])
    page.settle()
    expect(timeline(page)).toEqual(['join 1', 'in 1'])
  })

  it('waits for the turn that plays, and leaves the foe due', async () => {
    const page = await atRandomMenu()
    page.both('move rest', 'switch 2')
    page.end()
    page.live.scenery.choose(BEACH)
    expect(page.live.scenery.takes()).toBe('after-turn')
    page.both('move rest', `switch ${placeOf(page, 'Jellicent')}`)
    // The round's own menu closes first; the change then goes in with the client idle.
    page.atPick()
    expect(last(page)).toContain('write close')
    page.end()
    expect(last(page)).toEqual(CHANGE)
    page.end()
    expect(places(page)).toEqual([0, 1])
    page.settle()
    expect(joinsOf(page)).toEqual([[1], [2]])
    expect(timeline(page)).toEqual(['join 1', 'in 1', 'join 2', 'in 2'])
  })

  // Scene: the change runs at the open menu, and the next turn brings a new foe.
  it('takes nothing from the turn after an open menu', async () => {
    const page = await atRandomMenu()
    page.live.scenery.choose(BEACH)
    expect(last(page)).toEqual(AT_MENU)
    page.both('move rest', 'switch 2')
    page.atPick()
    expect(last(page)).toContain('write close')
    page.end()
    expect(places(page)).toEqual([0, 1])
    page.settle()
    expect(timeline(page)).toEqual(['join 1', 'in 1'])
  })
})

// Scene: the log ends a disguise in a message that gives the game nothing to play.
describe('the wait for the other player’s pick', () => {
  it('keeps its line where a foe is due and no block is', async () => {
    const page = await afterKo()
    const { log, request } = page.game.live.p1
    const fox = '|replace|p2a: Zoroark|Zoroark, L80, M\n'
    const queued = page.plans.length
    page.live.rejoin(RANDOM_ROOM, { ...page.game.live.p1, log: `${log}${fox}`, request })
    expect(page.live.progress()).toMatchObject({ phase: 'playing', waits: true })
    expect(page.line()).toBe(PICK_WAITS)
    expect(page.plans).toHaveLength(queued)
    page.live.scenery.choose(BEACH)
    expect(last(page)).toEqual(CHANGE)
    expect(page.line()).toBe(PICK_WAITS)
  })
})
