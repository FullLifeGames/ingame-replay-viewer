import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { Page } from '@playwright/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BATTLE } from '../src/gen5/battle-mons.fixtures.ts'
import { moveWrites } from '../src/gen5/live-moves.ts'
import { shot, slotsOf, transformedAt } from './gen5-live-page.ts'

/** A page whose core gives `picture`. */
const pageOf = (picture: Promise<string>) => ({ evaluate: () => picture }) as unknown as Page

describe('shot', () => {
  let dir = ''
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'irv-shot-'))
  })
  afterEach(() => {
    rmSync(dir, { recursive: true })
    vi.restoreAllMocks()
  })

  it("saves the core's frame", async () => {
    await shot(pageOf(Promise.resolve(Buffer.from('frame').toString('base64'))), dir, 'menu')
    expect(readFileSync(join(dir, 'menu.png'), 'utf8')).toBe('frame')
  })

  // Scene: the page stopped following the battle and paused the emulator (#185). EmulatorJS waits
  // without an end for the file of a picture, which a paused core never writes.
  it('goes on without a picture when the core writes none', async () => {
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true)
    await shot(pageOf(new Promise(() => undefined)), dir, 'opening-09', 20)
    expect(readdirSync(dir)).toEqual([])
    expect(write).toHaveBeenCalledWith(expect.stringContaining('no picture opening-09'))
  })
})

/** Invented: where the Pokémon stands in the memory of the spec. */
const AT = 0x40

/** A reader over `ram`, little-endian as the DS. */
const readerOf = (ram: Uint8Array) => (address: number, width: 1 | 2 | 4) =>
  Array.from({ length: width }, (_, i) => ram[address + i] ?? 0).reduceRight(
    (value, byte) => value * 256 + byte,
    0,
  )

describe('slotsOf', () => {
  // Scene: the live run reads at a menu what the page wrote for a Pokémon that copied moves: the
  // moves in use, as many as the count says, with their PP and most PP.
  it('reads the moves that the page wrote, up to the count', () => {
    const ram = new Uint8Array(AT + BATTLE.mon.size)
    const slots = [
      { slot: 0, move: 57, pp: 4, maxPp: 5 },
      { slot: 1, move: 105, pp: 5, maxPp: 5 },
      { slot: 2, move: 0, pp: 0, maxPp: 0 },
    ]
    for (const write of moveWrites(BATTLE, AT, { monId: 0, species: 'Ditto', slots, count: 2 })) {
      if (write.kind === 'bytes') ram.set(write.bytes, write.address)
    }
    expect(slotsOf(readerOf(ram), AT, BATTLE)).toEqual([
      { move: 57, pp: 4, maxPp: 5 },
      { move: 105, pp: 5, maxPp: 5 },
    ])
  })
})

describe('transformedAt', () => {
  // Scene: the live run reads after a Transform whether the client's copy turned into the other one.
  const mon = {
    ...BATTLE.mon,
    fields: { 'core.transformed': { offset: 9, size: 1, bit: 5, bits: 1 } },
  }

  it.each([
    ['the bit set', 0x20, true],
    ['only other bits set', 0xdf, false],
  ])('reads %s', (_, byte, turned) => {
    const ram = new Uint8Array(AT + BATTLE.mon.size)
    ram[AT + 9] = byte
    expect(transformedAt(readerOf(ram), AT, { mon })).toBe(turned)
  })
})
