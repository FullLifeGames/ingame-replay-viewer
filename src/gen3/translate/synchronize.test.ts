import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { moveOf } from '../tables/lookup'
import { doublesSceneOf, plain, popUp, sceneOf, streamOfLog } from '../testing'

// Bob's Tyranitar holds Synchronize and Alice's Dugtrio gives the status. From Gen 5 on the log
// names the ability on a line of its own, and the status after it has no cause (#224).
const SYNCHRONIZE = '|-activate|p2a: Tyranitar|ability: Synchronize'

const played = (...lines: string[]) => sceneOf(...lines).map(plain)

/** The scene of a status on the Pokémon at `side` of team slot 0. */
const given = (side: 'near' | 'far', status: 'brn' | 'psn' | 'par', said: string) => [
  { op: 'anim', side, anim: { brn: 'statusBrn', psn: 'statusPsn', par: 'statusPrz' }[status] },
  said,
  { op: 'status', side, slot: 0, status },
]

const up = popUp('far', 'Synchronize', true)
const down = popUp('far', 'Synchronize', false)

const moveOp = (name: string) => ({
  op: 'move',
  user: 'near',
  target: 'far',
  move: moveOf(name).number,
  animTurn: 0,
})

describe("Synchronize's pop-up from Gen 5 on", () => {
  it('opens over the status it gives back, with its animation, line and icon', () => {
    const scene = played('|-status|p2a: Tyranitar|brn', SYNCHRONIZE, '|-status|p1a: Dugtrio|brn')
    expect(scene).toEqual([
      ...given('far', 'brn', 'The opposing Tyranitar was burned!'),
      up,
      ...given('near', 'brn', 'Dugtrio was burned!'),
      down,
    ])
  })

  it('lists no fallback', () => {
    const lines = ['|-status|p2a: Tyranitar|brn', SYNCHRONIZE, '|-status|p1a: Dugtrio|brn']
    const fallbacks = streamOfLog(...lines).fallbacks.filter(({ line }) => line >= NEXT)
    expect(fallbacks).toEqual([])
  })

  it.each([
    ['a type', '|-immune|p1a: Dugtrio', "It doesn't affect Dugtrio…"],
    ['the same status', '|-fail|p1a: Dugtrio|brn', 'Dugtrio is already burned!'],
  ])('shows alone where the status meets %s, before the line of the log', (_, line, said) => {
    expect(played(SYNCHRONIZE, line)).toEqual([up, down, said])
  })

  // Showdown's bare failure: the source has another status. The pinned script shows the pop-up
  // alone, and Showdown marks the move's line `[still]`, though the game showed the move.
  it('shows alone, with no line, over a source that has another status', () => {
    const scene = played(
      '|move|p1a: Dugtrio|Scald||[still]',
      '|-damage|p2a: Tyranitar|73/100',
      '|-status|p2a: Tyranitar|brn',
      SYNCHRONIZE,
      '|-fail|p2a: Tyranitar',
    )
    expect(scene).toEqual([
      'Dugtrio used Scald!',
      moveOp('Scald'),
      { op: 'hit', side: 'far', effectiveness: 'normal' },
      { op: 'hp', side: 'far', hp: 73 },
      ...given('far', 'brn', 'The opposing Tyranitar was burned!'),
      up,
      down,
    ])
  })

  it('keeps a move that failed itself without an animation', () => {
    const scene = played('|move|p1a: Dugtrio|Thunder Wave||[still]', '|-fail|p1a: Dugtrio')
    expect(scene).toEqual(['Dugtrio used Thunder Wave!', 'But it failed!'])
  })

  it('closes before the status of the next target of a spread move', () => {
    const scene = doublesSceneOf(
      '|move|p1a: Dugtrio|Poison Gas|p2a: Tyranitar|[spread] p2a,p2b',
      '|-status|p2a: Tyranitar|psn',
      SYNCHRONIZE,
      '|-status|p1a: Dugtrio|psn',
      '|-status|p2b: Zapdos|psn',
    )
    const after = scene.slice(
      scene.findIndex((step) => JSON.stringify(step) === JSON.stringify(up)),
    )
    expect(after).toEqual([
      up,
      ...given('near', 'psn', 'Dugtrio was poisoned!'),
      down,
      { op: 'anim', side: 'farRight', anim: 'statusPsn' },
      'The opposing Zapdos was poisoned!',
      { op: 'status', side: 'farRight', slot: 1, status: 'psn' },
    ])
  })
})

// These play already: a status with its ability in the log runs inside the pop-up of its holder.
describe("an ability's status that the log names", () => {
  it.each([
    ['Static', 'par', 'Dugtrio is paralyzed, so it may be unable to move!'],
    ['Flame Body', 'brn', 'Dugtrio was burned!'],
  ] as const)("runs inside %s's pop-up", (name, status, said) => {
    const scene = played(
      `|-status|p1a: Dugtrio|${status}|[from] ability: ${name}|[of] p2a: Tyranitar`,
    )
    expect(scene).toEqual([
      popUp('far', name, true),
      ...given('near', status, said),
      popUp('far', name, false),
    ])
  })

  it("runs inside Gen 4's Synchronize", () => {
    const scene = played(
      '|-status|p1a: Dugtrio|psn|[from] ability: Synchronize|[of] p2a: Tyranitar',
    )
    expect(scene).toEqual([up, ...given('near', 'psn', 'Dugtrio was poisoned!'), down])
  })

  it('opens a pop-up for each target of Toxic Chain', () => {
    const chain = (at: string) => `|-status|${at}|tox|[from] ability: Toxic Chain|[of] p1a: Dugtrio`
    const scene = doublesSceneOf(chain('p2a: Tyranitar'), chain('p2b: Zapdos'))
    expect(scene.filter((step) => typeof step !== 'string' && step.op === 'ability')).toEqual(
      [1, 2].flatMap(() => [
        popUp('near', 'Toxic Chain', true),
        popUp('near', 'Toxic Chain', false),
      ]),
    )
  })

  it("runs inside the pop-up of an ally that the holder's partner touched", () => {
    const scene = doublesSceneOf(
      '|-status|p1a: Dugtrio|par|[from] ability: Static|[of] p1b: Skarmory',
    )
    expect(scene.map((step) => (typeof step === 'string' ? 'line' : step.op))).toEqual([
      'ability',
      'anim',
      'line',
      'status',
      'ability',
    ])
    expect(scene[0]).toEqual(popUp('nearRight', 'Static', true))
  })
})
