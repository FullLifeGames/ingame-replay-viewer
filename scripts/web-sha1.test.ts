// The page's own SHA-1 (src/web/sha1.ts), for a browser without crypto.subtle (#248), held against
// node:crypto, whose types the page's specs do not have.
import { createHash } from 'node:crypto'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { sha1Hex } from '../src/web/sha1'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('sha1Hex without crypto.subtle', () => {
  // The lengths around the padding's block edge, the empty message and a megabyte.
  it.each([0, 55, 56, 64, 2 ** 20])(
    'agrees with node:crypto and the browser way on %i bytes',
    async (length) => {
      const bytes = Uint8Array.from({ length }, (_, index) => (index * 167 + (index >> 9)) & 0xff)
      const expected = createHash('sha1').update(bytes).digest('hex')
      expect(await sha1Hex(bytes)).toBe(expected)
      vi.stubGlobal('crypto', {})
      expect(await sha1Hex(bytes)).toBe(expected)
    },
  )
})
