// The compiler's archive and the checkouts of the core's build (#266), on files of our own.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it, vi } from 'vitest'

import { cleanCheckout, pinnedArchive } from './gen5-core-tools'

const root = mkdtempSync(join(tmpdir(), 'gen5-core-tools-'))
afterAll(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('pinnedArchive', () => {
  const pin = createHash('sha256').update('whole').digest('hex')
  const writes = (text: string) =>
    vi.fn((to: string) => {
      writeFileSync(to, text)
      return Promise.resolve()
    })

  it('fetches the archive once and takes the one that stands there after that', async () => {
    const file = join(root, 'whole.tar.xz')
    await pinnedArchive(file, pin, writes('whole'))
    expect(readFileSync(file, 'utf8')).toBe('whole')
    const again = writes('other')
    await pinnedArchive(file, pin, again)
    expect(again).not.toHaveBeenCalled()
  })

  // Scene: the connection drops in the middle of the download, and the script runs again.
  it('takes no download that broke off for the archive', async () => {
    const file = join(root, 'broken.tar.xz')
    const breaks = (to: string) => {
      writeFileSync(to, 'wh')
      return Promise.reject(new Error('the connection dropped'))
    }
    await expect(pinnedArchive(file, pin, breaks)).rejects.toThrow('dropped')
    await pinnedArchive(file, pin, writes('whole'))
    expect(readFileSync(file, 'utf8')).toBe('whole')
  })

  // Scene: half an archive from a run of the older script.
  it('removes an archive with another hash and says to run again', async () => {
    const file = join(root, 'half.tar.xz')
    writeFileSync(file, 'wh')
    await expect(pinnedArchive(file, pin, writes('whole'))).rejects.toThrow(
      /not the pinned .*removed it.*run the script again/,
    )
    expect(existsSync(file)).toBe(false)
  })
})

// Scene: `lto` runs after `wait` in the same checkout of RetroArch, whose make takes every object
// that stands there for its own.
describe('cleanCheckout', () => {
  it('takes away what a build left and keeps the source', () => {
    const dir = join(root, 'checkout')
    mkdirSync(join(dir, 'obj'), { recursive: true })
    const git = (...args: string[]) =>
      execFileSync('git', ['-C', dir, ...args], { stdio: 'ignore' })
    execFileSync('git', ['init', '-q', dir])
    writeFileSync(join(dir, '.gitignore'), '*.o\n')
    writeFileSync(join(dir, 'main.c'), 'int main;')
    git('add', '.')
    git('-c', 'user.name=a', '-c', 'user.email=a@b.c', 'commit', '-q', '-m', 'source')
    for (const left of ['main.o', 'obj/part.o', 'melonds.js']) writeFileSync(join(dir, left), 'x')
    cleanCheckout(dir)
    expect(existsSync(join(dir, 'main.c'))).toBe(true)
    for (const left of ['main.o', 'obj', 'melonds.js'])
      expect(existsSync(join(dir, left))).toBe(false)
  })
})
