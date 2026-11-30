import { describe, expect, it } from 'vitest'

import { BACKGROUND_HOUR } from './background'
import { ENTRY, ROUTINE } from './direct-entry.fixtures'
import { park, type ParkSides } from './direct-park'
import { takeover } from './direct-takeover'
import type { MacroStep } from './macro'
import { FALLBACK_CLASS } from './trainer-class'

// Every address, offset, size and number here is invented (direct-entry.fixtures.ts): the
// setup's word, the four env members' offsets and widths, and each zone's background.

const SETUP = 0x0230003c

const boot = takeover(ENTRY, ROUTINE)
const pkm = (seed: number) => Uint8Array.from({ length: 0x60 }, (_, i) => (seed * 5 + i) % 256)
const SIDES: ParkSides = {
  names: { player: 'Ann', opponent: 'Bo' },
  parties: { player: [pkm(1)], opponent: [pkm(2)] },
  style: 'single',
  opponentClass: FALLBACK_CLASS,
  background: 'desert_resort',
}

const ENV = ['bgType', 'terrain', 'zoneId', 'hour'].map((member) => `fieldSituation.env.${member}`)

const stepsOn = (background: string) => park(ENTRY, boot, { ...SIDES, background }, []).steps
const named = (steps: readonly MacroStep[], name: string) =>
  steps.find((step) => 'name' in step && step.name === name)
const parkWrites = (steps: readonly MacroStep[]) => {
  const step = named(steps, 'park')
  return step?.kind === 'write' ? step.writes : []
}
const writtenChecks = (steps: readonly MacroStep[]) => {
  const step = named(steps, 'park-written')
  return step?.kind === 'until' ? step.checks : []
}

// Scene: a replay whose ID gives the desert (#144). The park writes the desert's background, the
// terrain of a path, the desert's zone and noon into the setup's fieldSituation.env, which the
// battle's view reads after the go.
describe('the park on a background', () => {
  const desert = stepsOn('desert_resort')

  it('writes the zone’s background, terrain and zone and the hour into the env', () => {
    const writes = parkWrites(desert).filter((write) => ENV.includes(write.field))
    expect(writes).toEqual([
      {
        kind: 'bytes',
        field: 'fieldSituation.env.bgType',
        address: SETUP,
        hops: [0x10],
        bytes: [0x13, 0],
      },
      {
        kind: 'bytes',
        field: 'fieldSituation.env.terrain',
        address: SETUP,
        hops: [0x18],
        bytes: [6, 0, 0, 0],
      },
      {
        kind: 'bytes',
        field: 'fieldSituation.env.zoneId',
        address: SETUP,
        hops: [0x16],
        bytes: [0xe9, 0],
      },
      {
        kind: 'bytes',
        field: 'fieldSituation.env.hour',
        address: SETUP,
        hops: [0x15],
        bytes: [BACKGROUND_HOUR],
      },
    ])
  })

  it('reads the four back in the frame after the write, beside the class and the counts', () => {
    const checks = writtenChecks(desert)
    expect(checks.filter((check) => ENV.includes(check.name))).toEqual([
      { name: 'fieldSituation.env.bgType', address: SETUP, hops: [0x10], width: 2, oneOf: [0x13] },
      { name: 'fieldSituation.env.terrain', address: SETUP, hops: [0x18], width: 4, oneOf: [6] },
      { name: 'fieldSituation.env.zoneId', address: SETUP, hops: [0x16], width: 2, oneOf: [0xe9] },
      {
        name: 'fieldSituation.env.hour',
        address: SETUP,
        hops: [0x15],
        width: 1,
        oneOf: [BACKGROUND_HOUR],
      },
    ])
    expect(checks.map((check) => check.name)).toEqual([
      'opponent.trainerClass',
      'battleStyle',
      'fieldSituation.bgm',
      ...ENV,
      'player.party.count',
      'opponent.party.count',
    ])
  })

  // Scene: two replays on the desert and in the cave differ in the env's members alone.
  it('moves only the background: every other write and step stays', () => {
    const cave = stepsOn('clay_tunnel')
    const outsideEnv = (steps: readonly MacroStep[]) =>
      parkWrites(steps).filter((write) => !ENV.includes(write.field))
    expect(outsideEnv(cave)).toEqual(outsideEnv(desert))
    expect(parkWrites(cave)).not.toEqual(parkWrites(desert))
    const others = (steps: readonly MacroStep[]) =>
      steps.filter((step) => !('name' in step) || !['park', 'park-written'].includes(step.name))
    expect(others(cave)).toEqual(others(desert))
  })

  it('throws by name on a zone the numbers lack', () => {
    expect(() => stepsOn('kite_hill')).toThrow('the numbers list no background kite_hill')
  })
})
