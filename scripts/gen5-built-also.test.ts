// The --also option of the built page server (#194): other addresses of the live server.
import { describe, expect, it } from 'vitest'

import { builtServerOptions } from './gen5-built.ts'

describe('builtServerOptions --also', () => {
  it('reads each --also origin, which names another address of the live server', () => {
    expect(
      builtServerOptions([
        '--built',
        '--live',
        '--also',
        'https://emerald.example',
        '--also',
        'http://192.0.2.10:5184',
      ]),
    ).toEqual({
      host: false,
      port: 5184,
      live: true,
      also: ['https://emerald.example', 'http://192.0.2.10:5184'],
    })
  })

  it('ends the start with a sentence for a bad --also origin or one without --live', () => {
    for (const bad of [
      'emerald.example',
      'https://emerald.example/live/',
      'ftp://x',
      'https://a b',
    ]) {
      expect(() => builtServerOptions(['--built', '--live', '--also', bad])).toThrow(
        /--also takes an origin such as https:\/\/name\.example/,
      )
    }
    expect(() => builtServerOptions(['--built', '--also', 'https://emerald.example'])).toThrow(
      /--also needs --live/,
    )
  })
})
