import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { promisify } from 'node:util'

import { describe, expect, it } from 'vitest'

import { isLoopback } from './live-guard.ts'

const GUARD = join(import.meta.dirname, 'live-guard.ts')
const run = promisify(execFile)

/** Runs `code` in a child Node with the guard preloaded; the addresses are the documentation range's. */
async function guarded(code: string): Promise<{ stdout: string; stderr: string }> {
  return run(process.execPath, ['--import', GUARD, '--input-type=module', '-e', code], {
    timeout: 20_000,
  })
}

/** The outcome of each attempt as one line: `ok` or the error's code. */
const OUTCOME = `
const outcome = (promise) => promise.then(() => 'ok', (error) => error.code ?? error.cause?.code ?? 'error')
`

describe('the guard of the local Showdown server', () => {
  it('refuses any host off the machine', async () => {
    const { stdout, stderr } = await guarded(`${OUTCOME}
import net from 'node:net'
import dns from 'node:dns'
import dgram from 'node:dgram'
const socket = net.connect(80, '192.0.2.1')
const connected = new Promise((resolve, reject) => { socket.on('connect', resolve); socket.on('error', reject) })
const looked = new Promise((resolve, reject) => dns.lookup('example.invalid', (error) => error ? reject(error) : resolve()))
const udp = dgram.createSocket('udp4')
const sent = new Promise((resolve, reject) => udp.send('x', 9, '192.0.2.1', (error) => error ? reject(error) : resolve()))
const results = await Promise.all([
  outcome(connected),
  outcome(looked),
  outcome(dns.promises.lookup('example.invalid')),
  outcome(sent),
  outcome(fetch('http://192.0.2.1:8080/')),
])
udp.close()
console.log(results.join(' '))
`)
    expect(stdout.trim().split(' ')).toEqual([
      'ECONNREFUSED',
      'ENOTFOUND',
      'ENOTFOUND',
      'ECONNREFUSED',
      'ECONNREFUSED',
    ])
    expect(stderr.trim().split('\n')).toEqual([
      'live-guard: refused 192.0.2.1:80',
      'live-guard: refused example.invalid (lookup)',
      'live-guard: refused 192.0.2.1:9',
      'live-guard: refused example.invalid (lookup)',
      'live-guard: refused 192.0.2.1:8080',
    ])
  })

  it('lets a connection on loopback pass, by address and by name', async () => {
    const server = createServer((socket) => socket.end('hi'))
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const { port } = server.address() as AddressInfo
    try {
      const { stdout, stderr } = await guarded(`
import net from 'node:net'
const read = (host) => new Promise((resolve, reject) => {
  const socket = net.connect(${String(port)}, host)
  let text = ''
  socket.on('data', (chunk) => { text += chunk })
  socket.on('end', () => resolve(text))
  socket.on('error', reject)
})
console.log(await read('127.0.0.1'), await read('localhost'))
`)
      expect(stdout.trim()).toBe('hi hi')
      expect(stderr).toBe('')
    } finally {
      server.close()
    }
  })

  it.each([
    ['127.0.0.1', true],
    ['127.1.2.3', true],
    ['::1', true],
    ['::ffff:127.0.0.1', true],
    ['localhost', true],
    ['LOCALHOST', true],
    ['192.0.2.1', false],
    ['0.0.0.0', false],
    ['::', false],
    ['127.0.0.1.example.invalid', false],
    ['example.invalid', false],
    ['', false],
  ])('counts %j as loopback: %s', (host, loopback) => {
    expect(isLoopback(host)).toBe(loopback)
  })
})
