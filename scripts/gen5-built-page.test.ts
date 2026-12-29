// What the build of the Gen 5 page puts into its folder (#266), with Vite's build and the pinned
// sources stood in for: our own core lies beside the licences page that describes it.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterAll, expect, it, vi } from 'vitest'

import { OWN_CORE_PATH, UNPACKER_PATH } from '../src/gen5/unpacker'
import { buildGen5Page } from './gen5-built'
import { GEN5_PATHS } from './gen5-paths'

const root = mkdtempSync(join(tmpdir(), 'gen5-built-page-'))
afterAll(() => {
  rmSync(root, { recursive: true, force: true })
})

vi.mock('vite', () => ({
  build: () => Promise.resolve([{ output: [{ type: 'chunk', code: 'unpacks()' }] }]),
}))
vi.mock('./gen5-licences-read.ts', () => ({
  readLicencesInput: () => ({}),
  writeLicencesPage: () => undefined,
}))

it('holds our own core where the machine has one, and the unpacker', async () => {
  const built = join(root, 'page')
  const ownCore = join(root, 'core/melonds-wasm.data')
  mkdirSync(built)
  mkdirSync(dirname(ownCore))
  Object.assign(GEN5_PATHS, { built, ownCore })
  await buildGen5Page()
  expect(readFileSync(join(built, UNPACKER_PATH), 'utf8')).toBe('unpacks()')
  expect(existsSync(join(built, OWN_CORE_PATH))).toBe(false)
  writeFileSync(ownCore, 'our core')
  await buildGen5Page()
  expect(readFileSync(join(built, OWN_CORE_PATH), 'utf8')).toBe('our core')
})
