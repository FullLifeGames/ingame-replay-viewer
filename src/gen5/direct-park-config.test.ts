import { describe, expect, it } from 'vitest'

import { ENTRY, ROUTINE } from './direct-entry.fixtures'
import { park, type ParkSides } from './direct-park'
import { takeover } from './direct-takeover'
import type { MacroStep } from './macro'
import { FALLBACK_CLASS } from './trainer-class'

// Every address, offset, bit and number here is invented (direct-entry.fixtures.ts): the setup's
// word, the config pointer's offset, the Config's bit-fields and the Set style's value.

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

const named = (steps: readonly MacroStep[], name: string) =>
  steps.find((step) => 'name' in step && step.name === name)

// Scene: the user's try-out (#178) played Black 2 in Shift style, which asks to switch after a
// foe faints; Showdown has no such choice. The park sets the player's options to Set style.
describe('the park sets the battle style of the options to Set', () => {
  const steps = park(ENTRY, boot, SIDES, []).steps

  it("writes the Config's battleStyle through the setup's config pointer, after the speed", () => {
    const step = named(steps, 'park')
    const writes = step?.kind === 'write' ? step.writes : []
    const fields = writes.map((write) => write.field)
    expect(fields.indexOf('config.battleStyle')).toBe(fields.indexOf('config.textSpeed') + 1)
    expect(writes.find((write) => write.field === 'config.battleStyle')).toEqual({
      kind: 'bits',
      field: 'config.battleStyle',
      address: SETUP,
      hops: [0x68, 1],
      mask: 0x18,
      value: 2 << 3,
    })
  })

  it('reads the Set style back under its mask before the go', () => {
    const step = named(steps, 'park-written')
    const checks = step?.kind === 'until' ? step.checks : []
    expect(checks.find((check) => check.name === 'config.battleStyle')).toEqual({
      name: 'config.battleStyle',
      address: SETUP,
      hops: [0x68, 1],
      width: 1,
      mask: 0x18,
      oneOf: [2 << 3],
    })
  })

  it('throws by name when the numbers lack the Set style', () => {
    const kept = Object.entries(ENTRY.constants).filter(([name]) => !name.includes('STYLE_SET'))
    const entry = { ...ENTRY, constants: Object.fromEntries(kept) }
    expect(() => park(entry, boot, SIDES, [])).toThrow(/CONFIG_BATTLE_STYLE_SET/)
  })
})
