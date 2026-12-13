import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from './backend/replay.fixtures'
import type { Bw2Numbers } from './bw2-numbers'
import { closeRun, firstCloseRun, holdRun, PICK, pickStep, roundRun } from './live-plan'
import type { MacroStep } from './macro'
import { MENU_NUMBERS } from './menu.fixtures'

// The invented numbers of the fixtures; the adapter's and the actions' addresses are made up.
const ADAPTER = 0x02180000
const ACTIONS = 0x02190000
const NUMBERS = {
  ...REPLAY_NUMBERS,
  ...MENU_NUMBERS,
  serverCommands: { ...REPLAY_NUMBERS.serverCommands, ...MENU_NUMBERS.serverCommands },
  commandFormats: { ...REPLAY_NUMBERS.commandFormats, ...MENU_NUMBERS.commandFormats },
} as unknown as Bw2Numbers

const BLOCK = { name: 'b1', lines: [9], commands: [{ command: 'SC_UPDATE_HP_GAUGE', args: [1] }] }

/** Each step by its kind and name, a press by its buttons. */
const named = (steps: readonly MacroStep[]) =>
  steps.map((step) => {
    if (step.kind === 'press') return `press ${step.buttons.join('+')}`
    return 'name' in step ? `${step.kind} ${step.name}` : step.kind
  })

const untilOf = (steps: readonly MacroStep[], name: string) => {
  const step = steps.find((each) => each.kind === 'until' && each.name === name)
  if (step?.kind !== 'until') throw new Error(`no until step ${name}`)
  return step
}

// Scene: the entry ended at the battle's first menu, which belongs to the game; a person may pick
// there at once.
describe('holdRun', () => {
  it('holds the server at the next frame, then waits for the pick with no limit', () => {
    const plan = holdRun(NUMBERS, ADAPTER)
    expect(plan.startAt).toBeUndefined()
    expect(plan.state).toBeUndefined()
    expect(named(plan.steps)).toEqual(['write hold', `until ${PICK}`, 'mark picked'])
    expect(untilOf(plan.steps, PICK).limit).toBe(Number.POSITIVE_INFINITY)
    expect(pickStep(plan)).toBe(1)
  })

  // Scene: turn 1 played on Showdown while the entry ran; the first menu closes by keys at once, as
  // no message may come to close it later.
  it('holds the server, then closes the first menu by keys when the battle moved on', () => {
    const plan = holdRun(NUMBERS, ADAPTER, 'single')
    const steps = named(plan.steps)
    expect(steps[0]).toBe('write hold')
    expect(steps.slice(1)).toEqual(named(firstCloseRun(NUMBERS, ADAPTER).steps))
    expect(pickStep(plan)).toBeUndefined()
    const double = named(holdRun(NUMBERS, ADAPTER, 'double').steps)
    expect(double.slice(1)).toEqual(named(firstCloseRun(NUMBERS, ADAPTER, 'double').steps))
  })
})

describe('roundRun', () => {
  // Scene: the turn played; the front's PP are set, and the turn's menu opens and waits for the
  // person (D8).
  it("plays the blocks, the front's PP and the menu, then waits with no limit", () => {
    const pp = [[{ command: 'SC_OP_SUBTRACT_PP', args: [9, 0, 8] }]]
    const plan = roundRun(NUMBERS, ADAPTER, { blocks: [BLOCK], pp, menu: 'turn' })
    expect(plan.startAt).toBeUndefined()
    expect(named(plan.steps)).toEqual([
      'write b1',
      'until b1',
      'mark b1-answered',
      'write pp1',
      'until pp1',
      'mark pp1-answered',
      'write menu-turn',
      `until ${PICK}`,
      'mark picked',
    ])
    expect(untilOf(plan.steps, PICK).limit).toBe(Number.POSITIVE_INFINITY)
    expect(pickStep(plan)).toBe(7)
  })

  // Scene: a pick was refused, or the Showdown tab chose first: a line of ours prints first.
  it('prints a line of ours before the blocks', () => {
    const plan = roundRun(NUMBERS, ADAPTER, {
      print: 'Your Showdown tab chose first.',
      blocks: [BLOCK],
    })
    expect(named(plan.steps).slice(0, 2)).toEqual(['until refused1-box', 'write refused1'])
    expect(named(plan.steps)).toContain('write b1')
    expect(pickStep(plan)).toBeUndefined()
  })

  it('opens a party list with no PP block', () => {
    const plan = roundRun(NUMBERS, ADAPTER, { blocks: [], menu: 'fainted', fill: [2] })
    expect(named(plan.steps)).toEqual(['write menu-fainted', `until ${PICK}`, 'mark picked'])
  })
})

// Scene: both of the player's Pokémon fainted in a double, and the party list fills their places.
it('opens a party list for the battle positions to fill', () => {
  const plan = roundRun(NUMBERS, ADAPTER, { blocks: [], menu: 'fainted', fill: [2, 4] })
  const open = plan.steps.find((step) => step.kind === 'write' && step.name === 'menu-fainted')
  const bytes =
    open?.kind === 'write' ? open.writes.map((write) => 'bytes' in write && write.bytes) : []
  expect(bytes.map((each) => Array.from(each || []).slice(0, 2))).toContainEqual([2, 4])
  expect(() => roundRun(NUMBERS, ADAPTER, { blocks: [], menu: 'fainted' })).toThrow(/no place/)
})

// Scene: the Showdown tab chose while the game's menu stood open.
describe('closeRun', () => {
  it('closes the menu, waits for the answer, then makes the next menu wait again', () => {
    const plan = closeRun(NUMBERS, ADAPTER, ACTIONS)
    expect(plan.startAt).toBeUndefined()
    expect(named(plan.steps)).toEqual([
      'write close',
      'until closed',
      'write reopen',
      'mark reopened',
    ])
    const [close, , reopen] = plan.steps
    expect(close?.kind === 'write' && close.writes[0]).toMatchObject({ address: ACTIONS - 24 })
    expect(reopen?.kind === 'write' && reopen.writes[0]).toMatchObject({ bytes: [0, 0, 0, 0] })
    expect(untilOf(plan.steps, 'closed').limit).toBeLessThan(Number.POSITIVE_INFINITY)
  })
})

// Scene: the Showdown tab chose turn 1 while the battle's first menu stood open; the page knows
// no cmdLimitTime yet (D6).
describe('firstCloseRun', () => {
  it('presses B, B, then the keys to the first move, and waits for the answer', () => {
    const plan = firstCloseRun(NUMBERS, ADAPTER)
    const presses = named(plan.steps).filter((step) => step.startsWith('press'))
    expect(presses).toEqual(
      ['B', 'B', 'X', 'Up', 'A', 'X', 'Up', 'Left', 'A'].map((key) => `press ${key}`),
    )
    expect(named(plan.steps).slice(-2)).toEqual(['until closed', 'mark first-closed'])
  })

  // Scene: the same in a double; the player may stand at the second Pokémon's move page.
  it('goes back to the first Pokémon of a double, then picks a move and a target for each', () => {
    const plan = firstCloseRun(NUMBERS, ADAPTER, 'double')
    const presses = named(plan.steps).filter((step) => step.startsWith('press'))
    const target = ['X', 'Up', 'Up', 'Left', 'A']
    const each = ['X', 'Up', 'A', ...target, ...target]
    const back = Array.from({ length: 8 }, () => 'B')
    expect(presses).toEqual([...back, ...each, ...each].map((key) => `press ${key}`))
    expect(named(plan.steps).slice(-2)).toEqual(['until closed', 'mark first-closed'])
  })

  // Scene: the left Pokémon's first move only the ally can take; it presses its second move and
  // the ally's plate, the right one its first move and the upper left plate.
  it('presses each Pokémon’s own move and plate when the request names them', () => {
    const first = [
      { slot: 3, plate: 3 },
      { slot: 0, plate: 0 },
    ]
    const plan = firstCloseRun(NUMBERS, ADAPTER, 'double', first)
    const presses = named(plan.steps).filter((step) => step.startsWith('press'))
    const home = ['X', 'Up', 'Up', 'Left']
    const left = ['X', 'Up', 'A', ...home, 'Down', 'Right', 'A', ...home, 'Down', 'Right', 'A']
    const right = ['X', 'Up', 'A', ...home, 'A', ...home, 'A']
    const back = Array.from({ length: 8 }, () => 'B')
    expect(presses).toEqual([...back, ...left, ...right].map((key) => `press ${key}`))
  })

  // Scene: one Pokémon left, so the game asks for one menu only; the chain presses once.
  it('presses for one Pokémon alone when the request names one', () => {
    const plan = firstCloseRun(NUMBERS, ADAPTER, 'double', [{ slot: 0, plate: 0 }])
    const presses = named(plan.steps).filter((step) => step.startsWith('press'))
    expect(presses).toHaveLength(8 + 3 + 5 + 5)
  })
})
