import { describe, expect, it } from 'vitest'

import type { ActorPlace } from '../src/gen5/bw2-numbers'
import { ENTRY, ROUTINE } from '../src/gen5/direct-entry.fixtures'
import { GAUGE } from '../src/gen5/hp-numbers.fixtures'
import type { MacroStep } from '../src/gen5/macro'
import type { RamCheck, RamRef } from '../src/gen5/ram-check'
import { FALLBACK_CLASS } from '../src/gen5/trainer-class'
import { firstRun, readMomentOptions } from './gen5-moment-args'
import { entryStyle, sessionPlan } from './gen5-moment-direct'

// Every address, offset, size and constant here is invented (src/gen5/direct-entry.fixtures.ts).

const NOW = 1_000_000
const CHECKS: RamCheck[] = [
  { name: 'adapter', address: 0x02150000, width: 4, mainRamPointer: true },
  { name: 'mode', address: 0x02150004, width: 4, oneOf: [2] },
]
const WATCH: RamRef[] = [{ name: 'mode', address: 0x02150004, width: 4 }]
const REFS = { checks: CHECKS, watch: WATCH }
const TRAINER: ActorPlace = { x: 30, z: 300 }

const noState = () => {
  throw new Error('a run from boot reads no state')
}
const noRoutine = () => {
  throw new Error('the walk reads no routine')
}
/** Invented sealed Pokémon of the fixture's PartyPkm size: two for the player, one opponent. */
const PKM = new Uint8Array(0x60).fill(5)
const parties = { player: [PKM, PKM], opponent: [PKM] }
const team = {
  parties,
  names: { player: 'Viewer', opponent: 'Showdown' },
  opponentClass: FALLBACK_CLASS,
  background: 'clay_tunnel',
}
const input = { refs: REFS, trainer: TRAINER, entry: ENTRY, gauge: GAUGE, readState: noState, team }
const lastMark = (steps: readonly MacroStep[]) =>
  steps.flatMap((step) => (step.kind === 'mark' ? [step.name] : [])).at(-1)

// Scene: the moment script plays the session's one plan until the battle's action menu.
describe('sessionPlan', () => {
  it('plays the walk as one plan, the continue route, and reads no routine', () => {
    const options = readMomentOptions(['--entry', 'walk', '--save', 'route-20'], NOW)
    const { plan, notes, hpNumbers } = sessionPlan(options, {
      ...input,
      readRoutine: noRoutine,
      team: undefined,
    })
    expect(plan).toEqual(firstRun(options.start, REFS, TRAINER, noState))
    expect(notes).toEqual([])
    expect(hpNumbers).toBe('HP numbers: shown')
  })

  it('plays the direct entry as one plan, from power-on through the park to the action menu', () => {
    const options = readMomentOptions(['--entry', 'direct'], NOW)
    const { plan } = sessionPlan(options, { ...input, readRoutine: () => ROUTINE })
    expect(plan.steps[0]).toMatchObject({ kind: 'until', name: 'takeover-window' })
    expect(lastMark(plan.steps)).toBe('battle')
    expect(plan.state).toBeUndefined()
    expect(plan.stateMarks).toEqual([])
    const park = plan.steps.find((step) => step.kind === 'write' && step.name === 'park')
    const fields = park?.kind === 'write' ? park.writes.map((write) => write.field) : []
    expect(fields.filter((field) => field.includes('.party.pkms['))).toEqual([
      'player.party.pkms[0]',
      'player.party.pkms[1]',
      'opponent.party.pkms[0]',
    ])
    expect(fields).toContain('battleStyle')
    expect(fields).toContain('config.battleStyle')
    expect(plan.watch.map((ref) => ref.name)).toEqual([
      'manager.queued',
      'manager.nextFunctions',
      'stage',
      'setup',
      'player.party',
      'opponent.party',
      'mode',
    ])
  })

  // Scene: a double (plan E-6, decision 5) writes its style at the park and reads it back.
  it('writes the double style at the park and reads it back before the go', () => {
    const options = readMomentOptions(['--entry', 'direct', '--battle', 'double'], NOW)
    const { plan } = sessionPlan(options, { ...input, readRoutine: () => ROUTINE })
    const park = plan.steps.find((step) => step.kind === 'write' && step.name === 'park')
    const style =
      park?.kind === 'write' ? park.writes.find((w) => w.field === 'battleStyle') : undefined
    expect(style).toMatchObject({ kind: 'bytes', bytes: [6, 0, 0, 0] })
    const written = plan.steps.find((step) => step.kind === 'until' && step.name === 'park-written')
    const check =
      written?.kind === 'until' ? written.checks.find((c) => c.name === 'battleStyle') : undefined
    expect(check?.oneOf).toEqual([ENTRY.constants.BTL_STYLE_DOUBLE])
  })

  // Scene: a doubles test replay (#167) plays a double with no --battle beside it.
  it("writes a replay's style at the park", () => {
    const options = readMomentOptions(['--replay', 'gen5vgc2013-2715845058'], NOW)
    const replayTeam = { ...team, replay: { style: 'double' as const } }
    const { plan } = sessionPlan(options, {
      ...input,
      team: replayTeam,
      readRoutine: () => ROUTINE,
    })
    const written = plan.steps.find((step) => step.kind === 'until' && step.name === 'park-written')
    const check =
      written?.kind === 'until' ? written.checks.find((c) => c.name === 'battleStyle') : undefined
    expect(check?.oneOf).toEqual([ENTRY.constants.BTL_STYLE_DOUBLE])
  })

  // Scene: the moment script reads a replay's style only once it built the replay.
  describe('entryStyle', () => {
    const vgc = ['--replay', 'gen5vgc2013-2715845058']
    const style = (args: string[], replay?: 'single' | 'double') =>
      entryStyle(readMomentOptions(args, NOW), replay)

    it("follows a replay's style, and --battle for the hand team", () => {
      expect(style(vgc, 'double')).toBe('double')
      expect(style([...vgc, '--battle', 'double'], 'double')).toBe('double')
      expect(style(['--replay', 'gen5ou-2718717830'], 'single')).toBe('single')
      expect(style(['--battle', 'double'])).toBe('double')
      expect(style([])).toBe('single')
    })

    it('refuses a --battle the replay does not play, and a replay with no style', () => {
      expect(() => style([...vgc, '--battle', 'single'], 'double')).toThrow(
        '--battle single does not fit the replay gen5vgc2013-2715845058, a double.',
      )
      expect(() => style(vgc)).toThrow("a replay's session needs the replay's style")
    })
  })

  // Scene: a --scene run with --replay writes the replay's far class (#143); the hand team the
  // Youngster's.
  it("writes the team's class into the opponent's setup", () => {
    const classOf = (opponentClass: string) => {
      const options = readMomentOptions(['--entry', 'direct'], NOW)
      const { plan } = sessionPlan(options, {
        ...input,
        team: { ...team, opponentClass },
        readRoutine: () => ROUTINE,
      })
      const park = plan.steps.find((step) => step.kind === 'write' && step.name === 'park')
      const writes = park?.kind === 'write' ? park.writes : []
      return writes.find((write) => write.field === 'opponent.trainerClass')
    }
    const wattson = ENTRY.trainerClasses.TRAINER_CLASS_WATTSON
    expect(classOf('TRAINER_CLASS_WATTSON')).toMatchObject({ bytes: [wattson, 0, 0, 0] })
    const youngster = ENTRY.trainerClasses[FALLBACK_CLASS]
    expect(classOf(FALLBACK_CLASS)).toMatchObject({ bytes: [youngster, 0, 0, 0] })
  })

  // Scene: a --scene run with --replay writes the background of the replay's ID (#144).
  it("writes the team's background into the setup's env", () => {
    const options = readMomentOptions(['--entry', 'direct'], NOW)
    const { plan } = sessionPlan(options, { ...input, readRoutine: () => ROUTINE })
    const park = plan.steps.find((step) => step.kind === 'write' && step.name === 'park')
    const writes = park?.kind === 'write' ? park.writes : []
    const zoneId = writes.find((write) => write.field === 'fieldSituation.env.zoneId')
    const cave = ENTRY.backgrounds.clay_tunnel?.zoneId ?? 0
    expect(zoneId).toMatchObject({ bytes: [cave & 0xff, cave >> 8] })
  })

  it('refuses the direct entry from a state, and with no parties to write', () => {
    const options = readMomentOptions(['--entry', 'direct'], NOW)
    const fromState = { ...options, start: { from: 'state' as const, state: 's5-battle' } }
    expect(() => sessionPlan(fromState, { ...input, readRoutine: () => ROUTINE })).toThrow(
      'the direct entry starts from boot',
    )
    const none = { ...input, readRoutine: () => ROUTINE, team: undefined }
    expect(() => sessionPlan(options, none)).toThrow('the direct entry needs both parties')
  })

  it('gives the cut of a name for the log', () => {
    const names = { player: 'Ann', opponent: 'Bartholomew' }
    const { notes } = sessionPlan(readMomentOptions(['--entry', 'direct'], NOW), {
      ...input,
      team: { ...team, names },
      readRoutine: () => ROUTINE,
    })
    expect(notes).toEqual([
      'opponent.name: "Bartholomew" cut to "Bartholo", the 8 characters it holds',
    ])
  })

  // Scene: the moment script's direct entry hides the near box's HP numbers (#137) unless the
  // scene asks to show them.
  it('hides the HP numbers right after mark battle-start, and with shown adds no step', () => {
    const named = (steps: readonly MacroStep[]) =>
      steps.map((step) => ('name' in step ? `${step.kind} ${step.name}` : step.kind))
    const hidden = sessionPlan(readMomentOptions([], NOW), { ...input, readRoutine: () => ROUTINE })
    const at = named(hidden.plan.steps).indexOf('mark battle-start')
    expect(named(hidden.plan.steps).slice(at, at + 3)).toEqual([
      'mark battle-start',
      'until gauges',
      'write hide-numbers',
    ])
    expect(hidden.hpNumbers).toBe('HP numbers: hidden in the near box')
    const options = readMomentOptions(['--hp-numbers', 'shown'], NOW)
    const shown = sessionPlan(options, { ...input, readRoutine: () => ROUTINE })
    expect(named(shown.plan.steps)).not.toContain('until gauges')
    expect(shown.plan.steps).toHaveLength(hidden.plan.steps.length - 2)
    expect(shown.hpNumbers).toBe('HP numbers: shown')
  })
})
