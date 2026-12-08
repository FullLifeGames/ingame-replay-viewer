import { describe, expect, it } from 'vitest'

import { directEntry } from './direct-entry'
import { ENTRY, ROUTINE } from './direct-entry.fixtures'
import { discSteps, DRAWN_LINE } from './disc'
import { STAGE } from './disc.fixtures'
import { takeover } from './direct-takeover'
import { numbersSteps } from './hp-numbers'
import { GAUGE } from './hp-numbers.fixtures'
import type { MacroStep } from './macro'
import type { RamCheck } from './ram-check'
import { FALLBACK_CLASS } from './trainer-class'

// Every address, offset, size and constant here is invented (direct-entry.fixtures.ts).

const BATTLE: RamCheck[] = [
  { name: 'adapter', address: 0x02150000, width: 4, mainRamPointer: true },
]
const NAMES = { player: 'Ann', opponent: 'Bo' }
const PKM = new Uint8Array(0x60).fill(7)
const SIDES = {
  names: NAMES,
  parties: { player: [PKM], opponent: [PKM] },
  style: 'single',
  opponentClass: FALLBACK_CLASS,
  background: 'castelia_city',
} as const

const { steps, notes, watch } = directEntry(ENTRY, ROUTINE, SIDES, BATTLE)
const names = steps.map((step) => ('name' in step ? `${step.kind} ${step.name}` : step.kind))
const at = (name: string) => names.indexOf(name)
const untilOf = (name: string) => {
  const step = steps.find((one) => one.kind === 'until' && one.name === name)
  return step?.kind === 'until' ? step : undefined
}

/** True for a step that never takes a frame once it holds: a mark, or an until of limit 0. */
const frameless = (step: MacroStep) =>
  step.kind === 'mark' || (step.kind === 'until' && step.limit === 0)

// Scene: two runs of the direct entry differed after the park, since the script queued the park's
// plan at wall time. As one plan, the park's writes follow the parked stage in the same frame.
describe('directEntry', () => {
  it('plays one plan of 22 steps from power-on to the action menu', () => {
    expect(names).toEqual([
      'until takeover-window',
      'write takeover',
      'until takeover-region',
      'mark takeover',
      'until routine-stage',
      'until noGameData',
      'until noSetup',
      'until park-region',
      'mark park',
      'until park-check',
      'write park',
      'until park-written',
      'until go-region',
      'write go',
      'until gone',
      'mark gone',
      'until battle-start',
      'mark battle-start',
      'until action',
      'mark action',
      'until battle',
      'mark battle',
    ])
    expect(steps).toHaveLength(22)
    expect(notes).toEqual([])
  })

  it('writes the park in the frame the routine reads parked: no step between takes a frame', () => {
    const between = steps.slice(at('until routine-stage') + 1, at('write park'))
    expect(between.length).toBeGreaterThan(0)
    expect(between.every(frameless)).toBe(true)
  })

  it("checks the routine's region at the takeover, at the park and before the go alike", () => {
    const { region } = takeover(ENTRY, ROUTINE)
    expect(untilOf('takeover-region')?.checks).toEqual(region)
    expect(untilOf('park-region')?.checks).toEqual(region)
    expect(untilOf('go-region')?.checks).toEqual(region)
    expect(at('write go')).toBe(at('until go-region') + 1)
  })

  it('writes the go after every other write, and nothing after it', () => {
    const writes = names.filter((name) => name.startsWith('write '))
    expect(writes).toEqual(['write takeover', 'write park', 'write go'])
  })

  it('watches the queue, the stage once, the setup and both party pointers', () => {
    expect(watch.map((ref) => ref.name)).toEqual([
      'manager.queued',
      'manager.nextFunctions',
      'stage',
      'setup',
      'player.party',
      'opponent.party',
    ])
  })

  it('gives the cuts of the names for the log', () => {
    const names = { player: 'Ann', opponent: 'Bartholomew' }
    const long = directEntry(ENTRY, ROUTINE, { ...SIDES, names }, BATTLE)
    expect(long.notes).toEqual([
      'opponent.name: "Bartholomew" cut to "Bartholo", the 8 characters it holds',
    ])
  })

  it('says the HP numbers stay shown when no gauge is given', () => {
    expect(directEntry(ENTRY, ROUTINE, SIDES, BATTLE).hpNumbers).toBe('HP numbers: shown')
  })

  // Scene: the hide waits for the gauges once the battle runs and writes before the near
  // send-in; the frames before the mark and every step after the two stay as they were.
  it('with hidden numbers puts until gauges and write hide-numbers right after mark battle-start and leaves every other step equal', () => {
    const hidden = directEntry(ENTRY, ROUTINE, { ...SIDES, hpNumbers: GAUGE }, BATTLE)
    const mark = at('mark battle-start') + 1
    const mash = untilOf('battle-start')?.mash
    expect(hidden.steps).toEqual([
      ...steps.slice(0, mark),
      ...numbersSteps(GAUGE, 'single', mash).steps,
      ...steps.slice(mark),
    ])
    expect(hidden.steps[mark]).toMatchObject({ kind: 'until', name: 'gauges', mash })
    expect(hidden.steps[mark + 1]).toMatchObject({ kind: 'write', name: 'hide-numbers' })
    expect(hidden.watch).toEqual(watch)
    expect(hidden.hpNumbers).toBe('HP numbers: hidden in the near box')
  })

  // Scene: in a film set with the option on, the disc's hide waits for the stage once the gauges
  // stand and writes before the screen fades in; every other step stays as it was.
  it("with the disc hidden in a film set puts until stage and write hide-disc after the HP numbers' steps", () => {
    const film = { ...SIDES, background: 'studio_11_1', hpNumbers: GAUGE } as const
    const numbers = directEntry(ENTRY, ROUTINE, film, BATTLE)
    const hidden = directEntry(ENTRY, ROUTINE, { ...film, disc: STAGE }, BATTLE)
    const after = at('mark battle-start') + 3
    const mash = untilOf('battle-start')?.mash
    expect(hidden.steps).toEqual([
      ...numbers.steps.slice(0, after),
      ...discSteps(STAGE, film, mash).steps,
      ...numbers.steps.slice(after),
    ])
    expect(hidden.steps.slice(after - 2, after + 2).map((step) => step.kind)).toEqual([
      'until',
      'write',
      'until',
      'write',
    ])
    expect(hidden.disc).toBe('disc: hidden in a film set')
    expect(numbers.disc).toBe(DRAWN_LINE)
    expect(hidden.hpNumbers).toBe(numbers.hpNumbers)
  })

  it('with the disc hidden and the HP numbers shown puts the hide right after mark battle-start', () => {
    const film = { ...SIDES, background: 'studio_11_1' } as const
    const drawn = directEntry(ENTRY, ROUTINE, film, BATTLE).steps
    const hidden = directEntry(ENTRY, ROUTINE, { ...film, disc: STAGE }, BATTLE)
    const mark = at('mark battle-start') + 1
    const mash = untilOf('battle-start')?.mash
    expect(hidden.steps).toEqual([
      ...drawn.slice(0, mark),
      ...discSteps(STAGE, film, mash).steps,
      ...drawn.slice(mark),
    ])
    expect(hidden.hpNumbers).toBe('HP numbers: shown')
  })

  // Scene: the default keeps every frame of #161.
  it('keeps every step outside the film sets, in a double and with the option off', () => {
    const film = { ...SIDES, background: 'studio_11_1' } as const
    const outside = directEntry(ENTRY, ROUTINE, { ...SIDES, disc: STAGE }, BATTLE)
    expect(outside.steps).toEqual(steps)
    expect(outside.disc).toBe(DRAWN_LINE)
    const double = { ...film, style: 'double' } as const
    const asked = directEntry(ENTRY, ROUTINE, { ...double, disc: STAGE }, BATTLE)
    expect(asked.steps).toEqual(directEntry(ENTRY, ROUTINE, double, BATTLE).steps)
    expect(directEntry(ENTRY, ROUTINE, film, BATTLE).disc).toBe(DRAWN_LINE)
  })

  // Scene: a double's two near boxes draw numbers too; one until and one write hide both.
  it("with hidden numbers in a double puts the double's steps right after mark battle-start", () => {
    const double = { ...SIDES, style: 'double' } as const
    const shown = directEntry(ENTRY, ROUTINE, double, BATTLE)
    const asked = directEntry(ENTRY, ROUTINE, { ...double, hpNumbers: GAUGE }, BATTLE)
    const mark =
      shown.steps.findIndex((step) => step.kind === 'mark' && step.name === 'battle-start') + 1
    const start = shown.steps[mark - 2]
    const mash = start?.kind === 'until' ? start.mash : undefined
    expect(asked.steps).toEqual([
      ...shown.steps.slice(0, mark),
      ...numbersSteps(GAUGE, 'double', mash).steps,
      ...shown.steps.slice(mark),
    ])
    expect(asked.hpNumbers).toBe('HP numbers: hidden in the near boxes')
  })
})
