// The parent of a module run that plays in one process (#194): wasm-run-choose.ts and wasm-live.ts
// start themselves again under the watch of wasm-run-progress.ts.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { playChild } from './wasm-run-child.ts'

async function withScript(text: string, play: (script: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'irv-child-'))
  try {
    const script = join(dir, 'child.mjs')
    writeFileSync(script, text)
    await play(script)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe('a run in its own watched process (#194)', { timeout: 30_000 }, () => {
  it('ends a child that prints nothing, and names the hang', async () => {
    await withScript('setInterval(() => undefined, 1000)', async (script) => {
      await expect(playChild('silent', script, [], { silenceSeconds: 2 })).rejects.toThrow(
        'silent: no frame for 2 s after frame 0, a hang inside the module',
      )
    })
  })

  it('names the ceiling when the child never ends', async () => {
    await withScript('setInterval(() => undefined, 1000)', async (script) => {
      await expect(playChild('long', script, [], { ceilingSeconds: 2 })).rejects.toThrow(
        'long: no end after 2 s, the ceiling for one stream',
      )
    })
  })

  it('passes the arguments on and fails with the child', async () => {
    await withScript('process.stdout.write(process.argv[2])', async (script) => {
      await expect(playChild('fine', script, ['--play'])).resolves.toBe('--play')
    })
    await withScript('process.exit(1)', async (script) => {
      await expect(playChild('bad', script, [])).rejects.toThrow('bad: the run failed (exit 1)')
    })
  })
})
