// A spread move in the stream (#160), in the order the engine tests of
// rom/gen3/test/replay_spread.c pin.
import { describe, expect, it } from 'vitest'

import type { BattlerPosition } from '../stream/format'
import { moveOf } from '../tables/lookup'
import { doublesSceneOf, pause, popUp, textOf, translatedDouble } from '../testing'

const FLUSH = { op: 'flushTextBox' }

const moveFrom = (user: string, target: string, name: string, animTurn = 0) => ({
  op: 'move',
  user,
  target,
  move: moveOf(name).number,
  animTurn,
})

/** HITs that play together, all with the one sound. */
const hits = (effectiveness: string, ...sides: BattlerPosition[]) => [
  { op: 'together', count: sides.length },
  ...sides.map((side) => ({ op: 'hit', side, effectiveness })),
]

/** HP bars that move together. */
const bars = (...to: [BattlerPosition, number][]) => [
  { op: 'together', count: to.length },
  ...to.map(([side, hp]) => ({ op: 'hp', side, hp })),
]

/** What moves on screen: the text aside, and what empties its box. */
const movesOf = (scene: ReturnType<typeof doublesSceneOf>) =>
  scene.filter((step) => typeof step === 'object' && step.op !== 'flushTextBox')

const ROCK_SLIDE = '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b'
const EARTHQUAKE = '|move|p1a: Dugtrio|Earthquake|p2b: Zapdos|[spread] p2a,p1b'

describe('a spread move', () => {
  // Scene: a Power Herb lets Dugtrio fire Razor Wind in the turn it charges.
  it('plays the same way when the log names those it hits in its animation', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Razor Wind||[still]',
      '|-prepare|p1a: Dugtrio|Razor Wind',
      '|-anim|p1a: Dugtrio|Razor Wind|p2a: Tyranitar|[spread] p2a,p2b',
      '|-crit|p2b: Zapdos',
      '|-damage|p2a: Tyranitar|60/100',
      '|-damage|p2b: Zapdos|40/100',
    )

    expect(movesOf(scene).slice(1)).toEqual([
      moveFrom('near', 'far', 'Razor Wind', 1),
      ...hits('normal', 'far', 'farRight'),
      ...bars(['far', 60], ['farRight', 40]),
    ])
    expect(textOf(scene).at(-1)).toBe('A critical hit on the opposing Zapdos!')
  })

  it('hits two foes together, moves their bars together, then says the lines of each', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Blizzard|p2a: Tyranitar|[spread] p2a,p2b',
      '|-crit|p2a: Tyranitar',
      '|-supereffective|p2b: Zapdos',
      '|-damage|p2a: Tyranitar|60/100',
      '|-damage|p2b: Zapdos|40/100',
      '|-unboost|p2a: Tyranitar|spe|1',
    )

    expect(scene).toEqual([
      'Dugtrio used Blizzard!',
      moveFrom('near', 'far', 'Blizzard'),
      ...hits('super', 'far', 'farRight'),
      ...bars(['far', 60], ['farRight', 40]),
      'A critical hit on the opposing Tyranitar!',
      { op: 'stat', side: 'far', stat: 'spe', stages: -1, arrows: 'one' },
      "The opposing Tyranitar's Speed fell!",
      FLUSH,
      "It's super effective on the opposing Zapdos!",
    ])
  })

  it('takes the ally and the foes in the order of the battlers, whatever the log has', () => {
    const scene = doublesSceneOf(
      '|move|p1b: Skarmory|Earthquake|p2b: Zapdos|[spread] p2b,p2a,p1a',
      '|-damage|p2b: Zapdos|40/100',
      '|-damage|p2a: Tyranitar|50/100',
      '|-damage|p1a: Dugtrio|60/100',
    )

    expect(movesOf(scene).slice(1)).toEqual([
      ...hits('normal', 'near', 'far', 'farRight'),
      ...bars(['near', 60], ['far', 50], ['farRight', 40]),
    ])
  })

  it.each([
    ['resisted', '|-resisted|p2b: Zapdos'],
    ['normal', '|-resisted|p2a: Tyranitar'],
  ])('sounds %s by its last target when none is hit super effectively', (sound, line) => {
    const damages = ['|-damage|p2a: Tyranitar|60/100', '|-damage|p2b: Zapdos|40/100']

    expect(doublesSceneOf(ROCK_SLIDE, line, ...damages)).toContainEqual({
      op: 'hit',
      side: 'far',
      effectiveness: sound,
    })
  })

  it('plays Expanding Force at two foes on its wide animation turn', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Expanding Force|p2a: Tyranitar|[spread] p2a,p2b',
      '|-damage|p2a: Tyranitar|60/100',
      '|-damage|p2b: Zapdos|40/100',
    )

    expect(scene).toContainEqual(moveFrom('near', 'far', 'Expanding Force', 1))
  })

  it('moves the bars one by one for two that share a place in the team (D7)', () => {
    const { instructions } = translatedDouble(
      '|switch|p2a: Zapdos|Zapdos|100/100',
      ROCK_SLIDE.replaceAll('Tyranitar', 'Zapdos'),
      '|-damage|p2a: Zapdos|60/100',
      '|-damage|p2b: Zapdos|40/100',
    )
    const ops = instructions.map(({ instruction }) => instruction)
    const move = ops.findIndex(({ op }) => op === 'move')

    expect(ops.slice(move + 1, move + 6)).toEqual([
      ...hits('normal', 'far', 'farRight'),
      { op: 'hp', side: 'far', hp: 60 },
      { op: 'hp', side: 'farRight', hp: 40 },
    ])
  })
})

describe('those a spread move does not hit', () => {
  it('say so before the MOVE, and the other one takes a single hit that names it', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p2b',
      '|-supereffective|p2b: Zapdos',
      '|-damage|p2b: Zapdos|20/100',
      '|-miss|p1a: Dugtrio|p2a: Tyranitar',
    )

    expect(scene).toEqual([
      'Dugtrio used Rock Slide!',
      pause('short', 0),
      'The opposing Tyranitar avoided the attack!',
      moveFrom('near', 'far', 'Rock Slide'),
      { op: 'hit', side: 'farRight', effectiveness: 'super' },
      { op: 'hp', side: 'farRight', hp: 20 },
      "It's super effective on the opposing Zapdos!",
    ])
  })

  it('show an ability that draws the move in before the MOVE', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Surf|p2a: Tyranitar|[spread] p2a',
      '|-ability|p2b: Zapdos|Storm Drain|boost',
      '|-boost|p2b: Zapdos|spa|1',
      '|-damage|p2a: Tyranitar|20/100',
    )
    const down = scene.findLastIndex((step) => typeof step === 'object' && step.op === 'ability')

    expect(scene[down]).toEqual(popUp('farRight', 'Storm Drain', false))
    expect(scene[down + 1]).toEqual(moveFrom('near', 'far', 'Surf'))
  })

  it('say so before the MOVE of a spread move that does no damage', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Growl|p2a: Tyranitar|[spread] p2b',
      '|-unboost|p2b: Zapdos|atk|1',
      '|-immune|p2a: Tyranitar',
    )

    expect(textOf(scene)).toEqual([
      'Dugtrio used Growl!',
      "It doesn't affect the opposing Tyranitar…",
      "The opposing Zapdos's Attack fell!",
    ])
    expect(scene[3]).toEqual(moveFrom('near', 'far', 'Growl'))
  })

  it('say so in a log that ends there', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Life Dew||[spread] p1a',
      '|-immune|p1b: Skarmory',
    )

    expect(scene).toContainEqual(moveFrom('near', 'near', 'Life Dew'))
  })
})

describe('the effectiveness of a spread move', () => {
  const both = (user: string, kind: string) =>
    doublesSceneOf(
      `|move|${user}|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b`,
      `|-${kind}|p2a: Tyranitar`,
      `|-${kind}|p2b: Zapdos`,
      '|-damage|p2a: Tyranitar|0 fnt',
      '|-damage|p2b: Zapdos|40/100',
      '|faint|p2a: Tyranitar',
    )

  it('is one line for two foes alike, said with the one opposite the user', () => {
    expect(textOf(both('p1a: Dugtrio', 'supereffective')).slice(1)).toEqual([
      "It's super effective on the opposing Tyranitar and Zapdos!",
      'The opposing Tyranitar fainted!',
    ])
    expect(textOf(both('p1b: Skarmory', 'resisted')).slice(1)).toEqual([
      'The opposing Tyranitar fainted!',
      "It's not very effective on the opposing Zapdos and Tyranitar.",
    ])
  })

  it('names the ally on its own', () => {
    const scene = doublesSceneOf(
      EARTHQUAKE,
      '|-supereffective|p2a: Tyranitar',
      '|-supereffective|p1b: Skarmory',
      '|-damage|p2a: Tyranitar|40/100',
      '|-damage|p1b: Skarmory|60/100',
    )

    expect(textOf(scene).slice(1)).toEqual([
      "It's super effective on the opposing Tyranitar!",
      "It's super effective on Skarmory!",
    ])
  })
})

describe('a substitute that a spread move hits', () => {
  const HIT = '|-damage|p2b: Zapdos|40/100'

  it('takes a hit with the others and moves no bar', () => {
    const scene = doublesSceneOf(
      ROCK_SLIDE,
      '|-activate|p2a: Tyranitar|move: Substitute|[damage]',
      HIT,
    )

    expect(movesOf(scene).slice(1)).toEqual([
      ...hits('normal', 'far', 'farRight'),
      { op: 'hp', side: 'farRight', hp: 40 },
    ])
  })

  it('fades after the hits when it breaks', () => {
    const scene = doublesSceneOf(ROCK_SLIDE, '|-end|p2a: Tyranitar|Substitute', HIT)

    expect(movesOf(scene).slice(1)).toEqual([
      ...hits('normal', 'far', 'farRight'),
      { op: 'hp', side: 'farRight', hp: 40 },
      { op: 'anim', side: 'far', anim: 'substituteFade' },
      { op: 'volatile', side: 'far', volatile: 'substitute', on: false },
    ])
  })
})
