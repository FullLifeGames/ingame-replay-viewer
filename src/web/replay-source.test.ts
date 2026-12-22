import { describe, expect, it } from 'vitest'

import JSON_OF from '../../test/fixtures/replays/gen5ou-2718717830.json'
import { FetchError } from './fetch'
import { ReplayInputError } from './replay-input'
import {
  ExampleLoadError,
  exampleSource,
  FileSizeError,
  fileSource,
  LARGEST_FILE,
  linkSource,
  SessionError,
} from './replay-source'

const ID = 'gen5ou-2718717830'
const URL_OF = `https://replay.pokemonshowdown.com/${ID}.json`
const failureOf = (work: Promise<unknown>): Promise<unknown> =>
  work.then(
    () => undefined,
    (error: unknown) => error,
  )

// Scene: a page takes a test replay, a link or a file and gets the replay's JSON and its place.
describe('exampleSource', () => {
  it('gives the JSON and names the example', async () => {
    const source = await exampleSource({ id: ID, load: () => Promise.resolve(1) })
    expect(source).toEqual({ json: 1, place: { source: 'example', replay: ID } })
  })

  it('names the example whose file did not arrive', async () => {
    const load = () => Promise.reject(new Error('offline'))
    const error = await failureOf(exampleSource({ id: ID, load }))
    expect(error).toBeInstanceOf(SessionError)
    expect(error).toMatchObject({ source: 'example', replay: ID })
    expect((error as SessionError).cause).toBeInstanceOf(ExampleLoadError)
  })
})

describe('linkSource', () => {
  const fetched: string[] = []
  const fetchJson = (url: string): Promise<unknown> => {
    fetched.push(url)
    return Promise.resolve(JSON_OF)
  }

  it('fetches the link and names it as typed', async () => {
    const source = await linkSource(fetchJson, `  ${ID} `)
    expect(fetched.at(-1)).toBe(URL_OF)
    expect(source).toEqual({ json: JSON_OF, place: { source: 'link', replay: ID }, near: 'p1' })
  })

  it('passes the near side and the turn of the link on', async () => {
    const source = await linkSource(fetchJson, `${URL_OF}?p2&turn=7`)
    expect(source).toMatchObject({ near: 'p2', turn: 7 })
  })

  it('names the step of a link it cannot read, and of an answer that fails', async () => {
    const bad = await failureOf(linkSource(fetchJson, 'https://example.com/x'))
    expect((bad as SessionError).cause).toBeInstanceOf(ReplayInputError)
    const gone = () => Promise.reject(new FetchError('gone', URL_OF, 404))
    const missing = await failureOf(linkSource(gone, ID))
    expect((missing as SessionError).message).toBe('Could not fetch the replay: gone')
    expect((missing as SessionError).cause).toBeInstanceOf(FetchError)
  })
})

describe('fileSource', () => {
  const file = (name: string, text: string, size = text.length) => ({
    name,
    size,
    text: () => Promise.resolve(text),
  })

  it('reads a saved JSON file and names it by its kind', async () => {
    const source = await fileSource(file('a.json', JSON.stringify(JSON_OF)))
    expect(source.json).toMatchObject({ id: ID })
    expect(source.place).toEqual({ source: 'file', replay: "a replay's JSON file" })
  })

  it('refuses a file over the size by its size, and one that holds no replay', async () => {
    const big = await failureOf(fileSource(file('big.html', 'x', LARGEST_FILE + 1)))
    expect((big as SessionError).cause).toBeInstanceOf(FileSizeError)
    expect(await failureOf(fileSource(file('a.txt', 'hello')))).toBeInstanceOf(SessionError)
  })
})
