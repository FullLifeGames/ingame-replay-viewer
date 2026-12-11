import { generateKeyPairSync } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { LIVE_PORTS, startLiveClient } from './live-serve.ts'

describe('live play’s ports and client', () => {
  it('uses the four ports of the plan', () => {
    expect(LIVE_PORTS).toEqual({ page: 5184, standIn: 5185, showdown: 5190, client: 5189 })
  })

  it('starts no server of Showdown’s client without its port, as the e2e runs', async () => {
    const said: string[] = []
    const ports = { page: 5186, standIn: 5187, showdown: 5191 }
    const key = generateKeyPairSync('rsa', { modulusLength: 1024 }).privateKey
    expect(await startLiveClient(ports, false, key, (line) => said.push(line))).toBeUndefined()
    expect(said).toEqual([])
  })
})
