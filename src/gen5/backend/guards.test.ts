import { describe, expect, it } from 'vitest'

import { GEN5_DOUBLES_LINES as DOUBLES } from './doubles-lines.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { doublePlayed, said } from './hit-item-testing.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The guards of a side and Telepathy (#225), in the invented double: Alice's Dugtrio (mon ID 40)
// and Skarmory (41) against Bob's Tyranitar (10) and Zapdos (11).
const [DUGTRIO, SKARMORY, TYRANITAR, ZAPDOS] = [40, 41, 10, 11]
const [NEAR_SIDE, FAR_SIDE] = [3 & NUMBERS.effects.sideMask, 2 & NUMBERS.effects.sideMask]

const moveMsg = (user: number, move: string) => ({
  command: 'SC_MOVE_MSG',
  args: [user, gen5Move(move)],
})
const names = (commands: readonly { command: string }[]) => commands.map(({ command }) => command)
const popup = (monId: number, ...commands: ReturnType<typeof said>[]) => [
  { command: 'SC_ABILITY_POPUP_IN', args: [monId] },
  ...commands,
  { command: 'SC_ABILITY_POPUP_OUT', args: [monId] },
]

// Scene: Skarmory readies Wide Guard, and Tyranitar's Rock Slide meets it. HandlerSideWideGuard
// takes each of the side out with its own line, and no target is left to show the move on.
describe('Wide Guard', () => {
  it('blocks a spread move for each Pokémon of its side, with no look', () => {
    const { commands, unplayed } = doublePlayed(
      '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio|[spread] ',
      '|-activate|p1a: Dugtrio|move: Wide Guard',
      '|-activate|p1b: Skarmory|move: Wide Guard',
    )
    expect(commands).toEqual([
      moveMsg(TYRANITAR, 'Rock Slide'),
      said(DOUBLES.wideGuardBlocked, DUGTRIO),
      said(DOUBLES.wideGuardBlocked, SKARMORY),
    ])
    expect(unplayed).toEqual([])
  })

  it('blocks beside a Protect, each with its own line', () => {
    const { commands, unplayed } = doublePlayed(
      '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio|[spread] ',
      '|-activate|p1a: Dugtrio|move: Protect',
      '|-activate|p1b: Skarmory|move: Wide Guard',
    )
    expect(commands.slice(1)).toEqual([
      said(LINES.protectBlocked, DUGTRIO),
      said(DOUBLES.wideGuardBlocked, SKARMORY),
    ])
    expect(unplayed).toEqual([])
  })

  it('leaves the one target the move still hits its look and the plain lines', () => {
    const { commands, unplayed } = doublePlayed(
      '|move|p2a: Tyranitar|Earthquake|p1a: Dugtrio|[spread] p2b',
      '|-activate|p1a: Dugtrio|move: Wide Guard',
      '|-activate|p1b: Skarmory|move: Wide Guard',
      '|-supereffective|p2b: Zapdos',
      '|-damage|p2b: Zapdos|50/100',
    )
    expect(names(commands)).toEqual([
      'SC_MOVE_MSG',
      'SC_MSG_SET',
      'SC_MSG_SET',
      'SC_MOVE_ANIM',
      'SC_OP_SUBTRACT_HP',
      'SC_DAMAGE_PLURAL',
      'SC_MSG_STD',
    ])
    expect(unplayed).toEqual([])
  })

  it('blocks a move with one target left, with no look', () => {
    const { commands, unplayed } = doublePlayed(
      '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio',
      '|-activate|p1a: Dugtrio|move: Wide Guard',
    )
    expect(commands).toEqual([
      moveMsg(TYRANITAR, 'Rock Slide'),
      said(DOUBLES.wideGuardBlocked, DUGTRIO),
    ])
    expect(unplayed).toEqual([])
  })
})

// Scene: Mienshao's Quick Guard meets a Fake Out. HandlerQuickGuard puts the side's line, and
// HandlerSideQuickGuard the line of the Pokémon it guards. The log writes the block with no
// `move:`.
describe('Quick Guard', () => {
  it.each([
    ['p1a: Dugtrio', NEAR_SIDE],
    ['p2a: Tyranitar', FAR_SIDE],
  ])('says its line with the side of %s', (user, side) => {
    const { commands, unplayed } = doublePlayed(
      `|move|${user}|Quick Guard|${user}`,
      `|-singleturn|${user}|Quick Guard`,
    )
    expect(commands.at(-1)).toEqual(said(DOUBLES.quickGuardSet, side))
    expect(unplayed).toEqual([])
  })

  it('blocks a priority move with its line and no look', () => {
    const { commands, unplayed } = doublePlayed(
      '|move|p2a: Tyranitar|Fake Out|p1a: Dugtrio',
      '|-activate|p1a: Dugtrio|Quick Guard',
    )
    expect(commands).toEqual([
      moveMsg(TYRANITAR, 'Fake Out'),
      said(DOUBLES.quickGuardBlocked, DUGTRIO),
    ])
    expect(unplayed).toEqual([])
  })
})

// Scene: the ally's Earthquake meets Telepathy. HandlerTelepathy takes its holder out inside the
// holder's pop-up.
describe('Telepathy', () => {
  it("says inside its pop-up that it avoids the ally's spread move", () => {
    const { commands, unplayed } = doublePlayed(
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar|[spread] p2a',
      '|-activate|p1b: Skarmory|ability: Telepathy',
      '|-damage|p2a: Tyranitar|50/100',
    )
    expect(commands.slice(1, 4)).toEqual(popup(SKARMORY, said(DOUBLES.telepathy, SKARMORY)))
    expect(unplayed).toEqual([])
  })

  it("takes the one target of the ally's move out, with no look", () => {
    const { commands, unplayed } = doublePlayed(
      '|move|p2b: Zapdos|Thunderbolt|p2a: Tyranitar',
      '|-activate|p2a: Tyranitar|ability: Telepathy',
    )
    expect(commands).toEqual([
      moveMsg(ZAPDOS, 'Thunderbolt'),
      ...popup(TYRANITAR, said(DOUBLES.telepathy, TYRANITAR)),
    ])
    expect(unplayed).toEqual([])
  })
})

// Scene: a log of Gen 2 to 4 writes Protect's block with no `move:`. The server takes the Pokémon
// out before it shows the move, so the look stays empty as after any protection.
describe('Protect in an older log', () => {
  it.each(['Protect', 'move: Protect'])('blocks `%s` with its line and no look', (written) => {
    const { commands, unplayed } = doublePlayed(
      '|move|p2a: Tyranitar|Fake Out|p1a: Dugtrio',
      `|-activate|p1a: Dugtrio|${written}`,
    )
    expect(commands).toEqual([moveMsg(TYRANITAR, 'Fake Out'), said(LINES.protectBlocked, DUGTRIO)])
    expect(unplayed).toEqual([])
  })
})
