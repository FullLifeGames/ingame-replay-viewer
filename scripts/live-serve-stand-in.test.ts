import type { Server } from 'node:http'
import { connect, createServer as createNetServer } from 'node:net'
import type { AddressInfo } from 'node:net'

import { describe, expect, it } from 'vitest'

import { PICKED_TEAM_PATH, PRACTICE_TEAMS_PATH } from '../src/web/practice/live-names.ts'
import { folder, get, portOf, servers, sockets } from './live-serve-helpers.ts'
import { startStandIn } from './live-serve-stand-in.ts'

/** The teams the stand-in offers in the specs. */
const TEAMS = [
  {
    name: 'Starmie, Ferrothorn and 4 more',
    format: 'gen5ou',
    team: 'Starmie|||-|hydropump|||||||',
  },
  { name: 'Tyranitar, Jirachi and 4 more', format: 'gen5ou', team: 'Tyranitar|||-|pursuit|||||||' },
]

/** Starts the stand-in; Showdown's port is a server of the spec that keeps what it got. */
async function standIn(picked: (index: number) => void = () => undefined) {
  let reached: (head: string) => void = () => undefined
  const got = new Promise<string>((resolve) => {
    reached = resolve
  })
  const showdown = createNetServer((socket) => {
    sockets.push(socket)
    let text = ''
    socket.on('data', (chunk: Buffer) => {
      text += chunk.toString('latin1')
      if (text.includes('\r\n\r\n')) reached(text)
    })
  })
  await new Promise<void>((resolve) => showdown.listen(0, '127.0.0.1', resolve))
  const showdownPort = (showdown.address() as AddressInfo).port
  const server = await startStandIn({
    host: false,
    port: 0,
    showdownPort,
    folder,
    teams: TEAMS,
    picked,
  })
  servers.push(server, showdown as unknown as Server)
  return { port: portOf(server), got }
}

describe('the stand-in server', () => {
  it('answers the stand-in under any battle address', async () => {
    const { port } = await standIn()
    for (const path of ['/', '/battle-gen5randombattle-1', '/battle-gen5ou-1000000001?x=1']) {
      const page = await get(port, path)
      expect([page.status, page.type, page.body], path).toEqual([
        200,
        'text/html',
        '<p>stand-in page</p>',
      ])
    }
    expect((await get(port, '/assets/page.js')).status).toBe(200)
    expect((await get(port, '/live/')).status).toBe(404)
    expect((await get(port, '/live/addon.user.js')).status).toBe(404)
    expect((await get(port, '/showdown.html')).status).toBe(404)
  })

  it('serves the practice teams packed, and hears which one the player took', async () => {
    const picks: number[] = []
    const { port } = await standIn((index) => picks.push(index))
    const teams = await get(port, PRACTICE_TEAMS_PATH)
    expect([teams.status, teams.type]).toEqual([200, 'application/json'])
    expect(JSON.parse(teams.body)).toEqual(TEAMS)
    const host = `127.0.0.1:${String(port)}`
    expect((await get(port, `${PICKED_TEAM_PATH}1`, host, 'POST')).status).toBe(204)
    expect((await get(port, `${PICKED_TEAM_PATH}2`, host, 'POST')).status).toBe(404)
    expect((await get(port, `${PICKED_TEAM_PATH}x`, host, 'POST')).status).toBe(404)
    expect((await get(port, `${PICKED_TEAM_PATH}0`)).status).toBe(404)
    expect((await get(port, '/', host, 'POST')).status).toBe(405)
    expect(picks).toEqual([1])
  })

  it('passes the battle socket on to Showdown', async () => {
    const { port, got } = await standIn()
    const client = connect(port, '127.0.0.1')
    sockets.push(client)
    const head = 'GET /showdown/websocket HTTP/1.1\r\nHost: 192.0.2.10:5185\r\nUpgrade: websocket'
    client.write(`${head}\r\nConnection: Upgrade\r\n\r\n`)
    expect(await got).toMatch(/^GET \/showdown\/websocket HTTP\/1\.1\r\n/)
  })
})
