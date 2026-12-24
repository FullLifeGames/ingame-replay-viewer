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

// The client's own addresses (#248), such as the https one that Emerald's frame needs.
describe('builtServerOptions --also-client', () => {
  it('reads each origin, with --also or without it', () => {
    expect(
      builtServerOptions([
        '--built',
        '--live',
        '--also-client',
        'https://name.example:8450',
        '--also-client',
        'http://192.0.2.11:5189',
      ]),
    ).toEqual({
      host: false,
      port: 5184,
      live: true,
      alsoClient: ['https://name.example:8450', 'http://192.0.2.11:5189'],
    })
  })

  it('ends the start with a sentence for a bad origin or one without --live', () => {
    for (const bad of ['name.example', 'https://name.example/start', 'https://a b']) {
      expect(() => builtServerOptions(['--built', '--live', '--also-client', bad])).toThrow(
        /--also-client takes an origin such as https:\/\/name\.example/,
      )
    }
    expect(() => builtServerOptions(['--built', '--also-client', 'https://name.example'])).toThrow(
      /--also-client needs --live/,
    )
  })
})
