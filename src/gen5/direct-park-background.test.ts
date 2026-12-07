import { describe, expect, it } from 'vitest'

import { BACKGROUND_HOUR, BACKGROUNDS } from './background'
import { ENTRY, ROUTINE } from './direct-entry.fixtures'
import { park, type ParkSides } from './direct-park'
import { takeover } from './direct-takeover'
import type { MacroStep } from './macro'
import { wordWrites } from './ram-write'
import { FALLBACK_CLASS } from './trainer-class'

// Every address, offset, size and number here is invented (direct-entry.fixtures.ts): the
// setup's word, the env members' offsets and widths, the variant's bit, and each background.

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

const SEASON = 'fieldSituation.env.season'
const VARIANT = 'alternateFieldVariant'
const ENV = ['bgType', 'terrain', 'zoneId', 'season', 'hour'].map(
  (member) => `fieldSituation.env.${member}`,
)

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
// terrain of a path, the desert's zone, spring and noon into the setup's fieldSituation.env, which
// the battle's view reads after the go.
describe('the park on a background', () => {
  const desert = stepsOn('desert_resort')

  it('writes the background’s row, terrain, zone and season and the hour into the env', () => {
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
        field: 'fieldSituation.env.season',
        address: SETUP,
        hops: [0x14],
        bytes: [11],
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

  it('reads the five back in the frame after the write, beside the class and the counts', () => {
    const checks = writtenChecks(desert)
    expect(checks.filter((check) => ENV.includes(check.name))).toEqual([
      { name: 'fieldSituation.env.bgType', address: SETUP, hops: [0x10], width: 2, oneOf: [0x13] },
      { name: 'fieldSituation.env.terrain', address: SETUP, hops: [0x18], width: 4, oneOf: [6] },
      { name: 'fieldSituation.env.zoneId', address: SETUP, hops: [0x16], width: 2, oneOf: [0xe9] },
      { name: 'fieldSituation.env.season', address: SETUP, hops: [0x14], width: 1, oneOf: [11] },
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
      'config.battleStyle',
      VARIANT,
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

  it('throws by name on a background the numbers lack', () => {
    expect(() => stepsOn('kite_hill')).toThrow('the numbers list no background kite_hill')
  })
})

const written = (background: string, field: string) =>
  parkWrites(stepsOn(background)).find((write) => write.field === field)
const readBack = (background: string, name: string) =>
  writtenChecks(stepsOn(background)).find((check) => check.name === name)

// Scene: the same grass in winter and in spring (#161). The game's clock gives the setup a season of
// its own, so the park writes one on every background.
describe('the park on a background with a season', () => {
  it('writes the season of winter and reads it back', () => {
    expect(written('route_19_winter', SEASON)).toMatchObject({ kind: 'bytes', bytes: [13] })
    expect(readBack('route_19_winter', SEASON)).toMatchObject({ hops: [0x14], oneOf: [13] })
  })

  it('writes spring for every background with no season of its own', () => {
    const spring = BACKGROUNDS.filter((name) => ENTRY.backgrounds[name]?.season === 11)
    expect(spring).toHaveLength(BACKGROUNDS.length - 1)
    for (const name of spring) {
      expect(written(name, SEASON), name).toMatchObject({ bytes: [11] })
      expect(readBack(name, SEASON), name).toMatchObject({ oneOf: [11] })
    }
  })
})

// Scene: the World Tournament's final shows the tournament's backdrop in its other variant (#161), a
// flag in a byte whose other bits hold the setup's own flags.
describe('the park on the tournament’s final', () => {
  const FLAG = { address: SETUP, hops: [0x6c], mask: 8 }

  it('writes the variant’s bit alone and reads it back', () => {
    const write = written('tournament_final', VARIANT)
    expect(write).toEqual({ kind: 'bits', field: VARIANT, ...FLAG, value: 8 })
    const check = { name: VARIANT, ...FLAG, width: 1, oneOf: [8] }
    expect(readBack('tournament_final', VARIANT)).toEqual(check)
    // The setup's byte at the flag's hop, its other bits set.
    const setup = 0x02301000
    const read = (address: number) => (address === SETUP ? setup : 0xf7f7f7f7)
    const words = write === undefined ? undefined : wordWrites(write, read)
    expect(words).toEqual({ words: [{ address: setup + 0x6c, value: 0xf7f7f7ff }] })
  })

  it('writes the bit clear for every other background', () => {
    for (const name of BACKGROUNDS.filter((one) => one !== 'tournament_final')) {
      expect(written(name, VARIANT), name).toEqual({
        kind: 'bits',
        field: VARIANT,
        ...FLAG,
        value: 0,
      })
      expect(readBack(name, VARIANT), name).toMatchObject({ mask: 8, oneOf: [0] })
    }
  })
})

// Scene: a film set stands past the end of the background table's lists (#161), so its row and its
// terrain fill a whole word, the highest bit included.
describe('the park on a background past the end of the lists', () => {
  const [bgType, terrain] = [0xc1d2e3f4, 0xfedcba98]
  const [route] = Object.values(ENTRY.backgrounds)
  const { BtlSetup } = ENTRY.layouts
  if (route === undefined || BtlSetup === undefined) throw new Error('the fixture lacks a layout')
  const wide = {
    ...ENTRY,
    layouts: {
      ...ENTRY.layouts,
      BtlSetup: {
        ...BtlSetup,
        fields: { ...BtlSetup.fields, 'fieldSituation.env.bgType': { offset: 0x70, size: 4 } },
      },
    },
    backgrounds: { film: { ...route, bgType, terrain } },
  }
  const steps = park(wide, boot, { ...SIDES, background: 'film' }, []).steps

  it('writes each as a whole word and reads it back', () => {
    const bytes = (field?: string) => parkWrites(steps).find((write) => write.field === field)
    expect(bytes(ENV[0])).toMatchObject({ bytes: [0xf4, 0xe3, 0xd2, 0xc1] })
    expect(bytes(ENV[1])).toMatchObject({ bytes: [0x98, 0xba, 0xdc, 0xfe] })
    const check = (name?: string) => writtenChecks(steps).find((one) => one.name === name)
    expect(check(ENV[0])).toMatchObject({ width: 4, oneOf: [bgType] })
    expect(check(ENV[1])).toMatchObject({ width: 4, oneOf: [terrain] })
  })
})
