// The build of Emerald's page (#194): the step that turns its base into ./ and drops the viewer's
// link, and what the server says when the game's outputs are not built.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { MODULE_BUILD_STEPS } from '../src/web/wasm/files.ts'
import { emeraldPageHtml, prepareEmerald } from './live-emerald-build.ts'
import { type EmeraldFolders, missingEmerald } from './live-emerald-files.ts'

const SOURCE = readFileSync(
  join(import.meta.dirname, '..', 'src', 'web', 'live', 'emerald', 'index.html'),
  'utf8',
)

describe('the HTML step', () => {
  it('turns the real page’s base into ./ and takes the viewer’s link out', () => {
    const html = emeraldPageHtml(SOURCE)
    expect(html).toContain('<base href="./" />')
    expect(html).not.toContain('../../')
    expect(html).not.toContain('index.html')
    expect(html).not.toContain('The replay viewer')
    expect(html).toContain('<a href="./licences.html">Licences</a>')
  })

  it('reads a base and a link that the build has written without the slash', () => {
    const built = SOURCE.replace('<base href="../../" />', '<base href="../../">')
    expect(emeraldPageHtml(built)).toContain('<base href="./">')
  })

  it('throws when the page has no such base or no such link', () => {
    expect(() => emeraldPageHtml(SOURCE.replace('<base href="../../" />', ''))).toThrow(/base/)
    expect(() => emeraldPageHtml(SOURCE.replace('The replay viewer', 'Home'))).toThrow(/link/)
  })
})

describe('preparing Emerald for the server', () => {
  const root = mkdtempSync(join(tmpdir(), 'live-emerald-prepare-'))
  afterAll(() => {
    rmSync(root, { recursive: true, force: true })
  })
  const folders = (name: string): EmeraldFolders => ({
    page: join(root, name, 'page'),
    rom: join(root, name, 'rom'),
    wasm: join(root, name, 'wasm'),
  })

  it('lists each missing output by its folder and name', () => {
    expect(missingEmerald(folders('none'))).toEqual([
      'rom/irv-emerald.bps',
      'rom/replay-slot.json',
      'wasm/irv-emerald.js',
      'wasm/irv-emerald-wasm.bps',
    ])
    const part = folders('part')
    mkdirSync(part.rom, { recursive: true })
    writeFileSync(join(part.rom, 'irv-emerald.bps'), 'x')
    expect(missingEmerald(part)).not.toContain('rom/irv-emerald.bps')
  })

  it('says what is missing and how to build it, and builds nothing', async () => {
    const said: string[] = []
    const result = await prepareEmerald(folders('say'), (line) => said.push(line))
    expect(result).toBe(false)
    expect(said).toHaveLength(1)
    expect(said[0]).toContain('rom/irv-emerald.bps')
    expect(said[0]).toContain('wasm/irv-emerald-wasm.bps')
    expect(said[0]).toContain(MODULE_BUILD_STEPS)
    expect(said[0]).toContain('Black 2')
  })

  it('says why the page did not build, and serves Black 2 alone', async () => {
    const all = folders('built')
    for (const dir of [all.rom, all.wasm]) mkdirSync(dir, { recursive: true })
    for (const [dir, name] of [
      [all.rom, 'irv-emerald.bps'],
      [all.rom, 'replay-slot.json'],
      [all.wasm, 'irv-emerald.js'],
      [all.wasm, 'irv-emerald-wasm.bps'],
    ] as const) {
      writeFileSync(join(dir, name), 'x')
    }
    const said: string[] = []
    const failing = () => Promise.reject(new Error('no such input'))
    expect(await prepareEmerald(all, (line) => said.push(line), failing)).toBe(false)
    expect(said).toEqual([
      'live: Emerald is not served: its page did not build (no such input). Black 2 plays as before.',
    ])
    let built: string | undefined
    const ok = (dir: string) => {
      built = dir
      return Promise.resolve()
    }
    expect(await prepareEmerald(all, () => undefined, ok)).toBe(true)
    expect(built).toBe(all.page)
  })
})
