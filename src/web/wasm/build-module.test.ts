// The build of the module from the picked file (run.ts): the file's check, the news that it
// passed, then the patch. Emerald's page in Showdown's room keeps the file and joins at that news
// (#248).
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fetchBytes, fetchJson } from '../fetch'
import type * as Rom from '../rom'
import { checkBaseRom, DumpRefusal } from '../rom'
import { buildModule } from './run'

const log: string[] = []

vi.mock('../rom', async (original) => ({
  ...(await original<typeof Rom>()),
  checkBaseRom: vi.fn(),
  readSlotDescription: vi.fn(() => ({})),
}))
vi.mock('../fetch', () => ({ fetchBytes: vi.fn(), fetchJson: vi.fn() }))

const FILE = new Blob([new Uint8Array(4)])

/** The check passes or fails with `refusal`; the patch's fetch fails, which ends the build. */
function arrange(refusal?: Error): void {
  vi.mocked(checkBaseRom).mockImplementation(() => {
    log.push('check')
    return refusal === undefined ? Promise.resolve(new Uint8Array(4)) : Promise.reject(refusal)
  })
  vi.mocked(fetchBytes).mockImplementation(() => {
    log.push('patch')
    return Promise.reject(new Error('no patch for the test'))
  })
  vi.mocked(fetchJson).mockResolvedValue({})
}

afterEach(() => {
  log.length = 0
  vi.clearAllMocks()
})

describe('buildModule', () => {
  it('says that the file passed after its check and before the patch', async () => {
    arrange()
    const built = buildModule(FILE, () => log.push('checked'))
    await expect(built).rejects.toThrow('no patch for the test')
    expect(log).toEqual(['check', 'checked', 'patch'])
  })

  it('says nothing for a wrong file', async () => {
    arrange(new DumpRefusal('refused for the test'))
    const checked = vi.fn()
    await expect(buildModule(FILE, checked)).rejects.toThrow(DumpRefusal)
    expect(checked).not.toHaveBeenCalled()
  })

  // A fault in the page's own step is no fault of the file.
  it("rejects with the callback's own error and fetches no patch", async () => {
    arrange()
    const fault = new Error('the callback failed for the test')
    const built = buildModule(FILE, () => {
      throw fault
    })
    await expect(built).rejects.toBe(fault)
    expect(log).toEqual(['check'])
  })
})
