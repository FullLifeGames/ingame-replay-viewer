import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { Page } from '@playwright/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { shot } from './gen5-live-page.ts'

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
