import { describe, expect, it } from 'vitest'

import { uploadDay } from './replay-metadata.ts'

// The upload day of a replay JSON, which the census of Gen 3 (#171), the census of Gen 5 OU logs
// (#141) and the count of newer content (#169) share.

describe('the upload day', () => {
  it('is the UTC day of Showdown’s upload time in seconds', () => {
    expect(uploadDay(Date.UTC(2026, 10, 28, 23, 59) / 1000)).toBe('2026-11-28')
  })

  it('is unknown for a JSON that holds no time', () => {
    expect(uploadDay(undefined)).toBe('unknown')
    expect(uploadDay('2026-11-28')).toBe('unknown')
  })
})
