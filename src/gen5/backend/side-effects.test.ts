import { describe, expect, it } from 'vitest'

import { DOUBLES_NEXT, doublesScriptOf } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented double of REPLAY_NUMBERS: Alice's Dugtrio (mon ID 40) and Skarmory (41) in client 3,
// Bob's Tyranitar (10) and Zapdos (11) in client 2. A guard of a side starts as
// CommonCreateSideEffect puts its standard line with the side (GetClientSide of the client), and
// ends as ServerDisplay_SideEffectEnd puts its own with the side; Follow Me and Rage Powder share
// HandlerFollowMeTextSet, whose one line names the Pokémon (#202). Line 0 is `|turn|1`.
const [NEAR_SIDE, FAR_SIDE] = [3 & NUMBERS.effects.sideMask, 2 & NUMBERS.effects.sideMask]

/** What the writer gives each line after `|turn|1`, by its offset, and what it lists unplayed. */
function written(...lines: string[]) {
  const script = doublesScriptOf('|turn|1', ...lines)
  const { actions, fallbacks } = writeScript(script, NUMBERS)
  const events = actions.flat()
  return {
    fallbacks,
    at: (offset: number) =>
      events
        .filter((event) => event.line === DOUBLES_NEXT + offset)
        .flatMap(({ commands }) => commands)
        .filter(({ command }) => command !== 'SC_HIDE_MSG_WINDOW'),
  }
}

const line = (name: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => ({
  command: GEN5_EFFECT_LINES[name].bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD',
  message: lineId(NUMBERS.text, GEN5_EFFECT_LINES[name]),
  args,
})

// Scene: each side sets up Tailwind and Light Screen, and each ends. The game picks the foe's row of
// the line by the side that the line names.
describe.each([
  ['Tailwind', 'tailwindSet', 'tailwindEnd'],
  ['Light Screen', 'lightScreenSet', 'lightScreenEnd'],
] as const)('%s', (name, set, end) => {
  it.each([
    ['Alice', 'p1: Alice', 'p1a: Dugtrio', NEAR_SIDE],
    ['Bob', 'p2: Bob', 'p2a: Tyranitar', FAR_SIDE],
  ])('starts and ends for %s with its side', (_, side, user, argument) => {
    const run = written(
      `|move|${user}|${name}|${user}`,
      `|-sidestart|${side}|move: ${name}`,
      '|',
      `|-sideend|${side}|move: ${name}`,
    )
    expect(run.at(2)).toEqual([line(set, argument)])
    expect(run.at(4)).toEqual([line(end, argument)])
    expect(run.fallbacks).toEqual([])
  })
})

// Scene: Zapdos readies Wide Guard for Bob's side. HandlerWideGuard creates a side effect of one
// turn with the line of the side.
describe('Wide Guard', () => {
  it('says its line with the side of its user', () => {
    const run = written(
      '|move|p2b: Zapdos|Wide Guard|p2b: Zapdos',
      '|-singleturn|p2b: Zapdos|Wide Guard',
    )
    expect(run.at(2)).toEqual([line('wideGuardSet', FAR_SIDE)])
    expect(run.fallbacks).toEqual([])
  })
})

// Scene: Tyranitar uses Rage Powder and Skarmory Follow Me; Dugtrio's attack then goes to the one
// that drew it. HandlerFollowMeTextSet puts the one line with the user; the bait puts nothing.
describe('Rage Powder and Follow Me', () => {
  it.each([
    ['Rage Powder', 'p2a: Tyranitar', 10],
    ['Follow Me', 'p1b: Skarmory', 41],
  ])('says the line of %s with its user', (name, user, monId) => {
    const run = written(`|move|${user}|${name}|${user}`, `|-singleturn|${user}|move: ${name}`)
    expect(run.at(2)).toEqual([line('followMe', monId)])
    expect(run.fallbacks).toEqual([])
  })

  it('plays a hit on the Pokémon that drew it at its place', () => {
    const run = written(
      '|move|p2a: Tyranitar|Rage Powder|p2a: Tyranitar',
      '|-singleturn|p2a: Tyranitar|move: Rage Powder',
      '|move|p1a: Dugtrio|Brick Break|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|60/100',
    )
    const anim = run.at(3).find(({ command }) => command === 'SC_MOVE_ANIM')
    expect(anim?.args.slice(0, 2)).toEqual([1, 0])
    expect(run.at(4).map(({ command }) => command)).toContain('SC_OP_SUBTRACT_HP')
    expect(run.fallbacks).toEqual([])
  })
})
