import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from './backend/replay.fixtures'
import type { Bw2Numbers } from './bw2-numbers'
import { closeRun, holdRun, joinedRun, PICK, pickStep, roundRun } from './live-plan'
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

  // Scene: turn 1 played on Showdown while the entry ran; the first menu closes by time at once,
  // as no message may come to close it later (#262).
  it('holds the server, then closes the first menu by time when the battle moved on', () => {
    const plan = holdRun(NUMBERS, ADAPTER, { close: ACTIONS })
    const steps = named(plan.steps)
    expect(steps[0]).toBe('write hold')
    expect(steps.slice(1)).toEqual(named(closeRun(NUMBERS, ADAPTER, ACTIONS).steps))
    expect(plan.steps.some(({ kind }) => kind === 'press')).toBe(false)
    expect(pickStep(plan)).toBeUndefined()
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

// Scene: Roar drags out a foe that a Random Battle has not shown before (#269).
describe('joinedRun', () => {
  const run = roundRun(NUMBERS, ADAPTER, { blocks: [BLOCK], menu: 'turn' })
  const writes = [{ kind: 'bytes', field: 'invented', address: ACTIONS, bytes: [7] }] as const

  it('writes the foe before every step of the run, whose pick stays findable', () => {
    const plan = joinedRun(run, writes)
    expect(named(plan.steps)).toEqual(['write joins', ...named(run.steps)])
    expect(plan.steps[0]).toMatchObject({ writes })
    expect(pickStep(plan)).toBe((pickStep(run) ?? NaN) + 1)
  })

  it('leaves a run with no foe to write as it is', () => {
    expect(joinedRun(run, [])).toBe(run)
  })
})
