import { describe, expect, it } from 'vitest'

import { refusedHost, unexpectedRefusals } from './live-refused.ts'

describe('the hosts the guard refused', () => {
  it('reads the host of each line the guard writes', () => {
    expect(refusedHost('live-guard: refused check.torproject.org:443')).toBe('check.torproject.org')
    expect(refusedHost('live-guard: refused pokemonshowdown.com (lookup)')).toBe(
      'pokemonshowdown.com',
    )
    expect(refusedHost('live-guard: refused example.invalid (query)')).toBe('example.invalid')
    expect(refusedHost('live-guard: refused 192.0.2.1 (query)')).toBe('192.0.2.1')
    expect(refusedHost('something else')).toBe('something else')
  })

  it('lets the two hosts the pinned server asks by itself pass, and no other', () => {
    expect(
      unexpectedRefusals([
        'live-guard: refused check.torproject.org:443',
        'live-guard: refused pokemonshowdown.com (lookup)',
        'live-guard: refused example.invalid (query)',
      ]),
    ).toEqual(['example.invalid'])
  })
})
