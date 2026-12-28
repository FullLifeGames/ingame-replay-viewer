import { describe, expect, it, vi } from 'vitest'

import { fetchCore, NO_CORE } from './core-fetch'

const OWN = '/gen5-core/melonds-wasm.data'
const PUBLISHED = '/emulatorjs/data/cores/melonds-wasm.data'
const plain = { threads: false, webgl2: true, core: 'own' } as const

/** A server that answers `files` alone and drops the connection at `cut`; it keeps what it was
 * asked. */
function server(files: Readonly<Record<string, string>>, cut?: string) {
  const asked: string[] = []
  const fetcher = vi.fn<(path: string) => Promise<Response>>((path) => {
    asked.push(path)
    if (path === cut) return Promise.reject(new TypeError('network'))
    const body = files[path]
    return Promise.resolve(new Response(body ?? 'none', { status: body === undefined ? 404 : 200 }))
  })
  return { asked, fetcher }
}

/** What stands in the Blob that `url` names. */
const textAt = async (url: string) => (await fetch(url)).text()

describe('fetchCore', () => {
  it('gives our own build as a Blob URL when the server holds it', async () => {
    const { asked, fetcher } = server({ [OWN]: 'ours', [PUBLISHED]: 'published' })
    const got = await fetchCore(plain, fetcher)
    if ('problem' in got) throw new Error(got.problem)
    expect(got).toMatchObject({ builder: 'own', kind: 'plain', file: 'melonds-wasm.data' })
    expect(await textAt(got.url)).toBe('ours')
    expect(asked).toEqual([OWN])
  })

  // Scene (#266): a server without build/gen5/core/. EmulatorJS would go to its CDN for a core that
  // answers 404, so it gets the published core from our own server, already fetched.
  it.each([
    ['answers 404', undefined],
    ['drops the connection', OWN],
  ])('gives the published core of our own server when ours %s', async (_, cut) => {
    const { asked, fetcher } = server({ [PUBLISHED]: 'published' }, cut)
    const got = await fetchCore(plain, fetcher)
    if ('problem' in got) throw new Error(got.problem)
    expect(got.builder).toBe('emulatorjs')
    expect(await textAt(got.url)).toBe('published')
    expect(asked).toEqual([OWN, PUBLISHED])
  })

  // Scene: the answer has begun, and the connection drops before the core is whole.
  it('gives the published core when ours breaks off halfway', async () => {
    const { fetcher } = server({ [PUBLISHED]: 'published' })
    const halfway = (path: string) =>
      path === OWN
        ? Promise.resolve({ ok: true, blob: () => Promise.reject(new TypeError('network')) })
        : fetcher(path)
    const got = await fetchCore(plain, halfway)
    if ('problem' in got) throw new Error(got.problem)
    expect(got.builder).toBe('emulatorjs')
    expect(await textAt(got.url)).toBe('published')
  })

  it('says so when the server holds neither, and asks no other host', async () => {
    const { asked, fetcher } = server({})
    expect(await fetchCore(plain, fetcher)).toEqual({ problem: NO_CORE })
    expect(asked.every((path) => path.startsWith('/'))).toBe(true)
  })
})
