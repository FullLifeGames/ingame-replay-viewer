// The specs' shared ground for live-serve*.test.ts: a folder of built pages, the servers and
// sockets to close, and a plain GET (#196).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo, Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll } from 'vitest'

export const folder = mkdtempSync(join(tmpdir(), 'live-serve-'))
export const servers: Server[] = []
export const sockets: Socket[] = []

beforeAll(() => {
  mkdirSync(join(folder, 'assets'))
  writeFileSync(join(folder, 'live.html'), '<p>live page</p>')
  writeFileSync(join(folder, 'showdown.html'), '<p>stand-in page</p>')
  writeFileSync(join(folder, 'assets', 'page.js'), 'export {}')
  mkdirSync(join(folder, 'gen5'))
  writeFileSync(join(folder, 'gen5', 'index.html'), '<p>Gen 5 page</p>')
})

afterAll(() => {
  for (const socket of sockets) socket.destroy()
  for (const server of servers) server.close()
  rmSync(folder, { recursive: true, force: true })
})

export const portOf = (server: Server): number => (server.address() as AddressInfo).port

export interface Answer {
  status: number
  type: string | undefined
  location: string | undefined
  body: string
}

/** GET `path` on 127.0.0.1:`port`, asked under the address `host`; or another method. */
export function get(
  port: number,
  path: string,
  host: string | Record<string, string> = `127.0.0.1:${String(port)}`,
  method = 'GET',
): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const headers = typeof host === 'string' ? { Host: host } : host
    const options = { host: '127.0.0.1', port, path, method, headers }
    const asked = request(options, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => (body += chunk))
      res.on('end', () => {
        const { 'content-type': type, location } = res.headers
        resolve({ status: res.statusCode ?? 0, type, location, body })
      })
    })
    asked.on('error', reject)
    asked.end()
  })
}
