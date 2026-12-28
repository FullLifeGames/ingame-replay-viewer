import { describe, expect, it } from 'vitest'

import { coresFor, emulatorPaths, OWN_CORE_PATH, UNPACKER_PATH } from './unpacker'

// Scene: EmulatorJS looks up EJS_paths by a file's last path segment (emulator.js, downloadFile).
describe('emulatorPaths', () => {
  const lookUp = (dataPath: string, file: string) =>
    emulatorPaths({ file: 'melonds-wasm.data', url: 'blob:core' })[
      `${dataPath}${file}`.split('/').pop() ?? ''
    ]

  it("resolves EmulatorJS's 7z unpacker to the page's own worker script", () => {
    expect(lookUp('/emulatorjs/data/', 'compression/extract7z.js')).toBe(UNPACKER_PATH)
    expect(UNPACKER_PATH).toMatch(/^\/[a-z0-9-]+\.js$/)
  })

  it('leaves every other file of EmulatorJS where it is', () => {
    for (const file of ['loader.js', 'src/emulator.js', 'compression/extractzip.js'])
      expect(lookUp('/emulatorjs/data/', file)).toBeUndefined()
  })

  // Scene (#266): the page has fetched the core, and EmulatorJS takes it from the Blob URL.
  it('hands EmulatorJS the fetched core for its file name, and no other core', () => {
    expect(lookUp('/emulatorjs/data/', 'cores/melonds-wasm.data')).toBe('blob:core')
    expect(lookUp('/emulatorjs/data/', 'cores/melonds-thread-wasm.data')).toBeUndefined()
    expect(lookUp('/emulatorjs/data/', 'cores/melonds-legacy-wasm.data')).toBeUndefined()
  })
})

describe('coresFor', () => {
  const plain = '/emulatorjs/data/cores/melonds-wasm.data'

  // Scene (#266): the server holds no build of ours.
  it('names our own build first and the published core of our own server after it', () => {
    expect(coresFor({ threads: false, core: 'own' })).toEqual({
      file: 'melonds-wasm.data',
      tries: [
        { builder: 'own', path: OWN_CORE_PATH },
        { builder: 'emulatorjs', path: plain },
      ],
    })
  })

  it("names the published core alone when the address asks for EmulatorJS's", () => {
    expect(coresFor({ threads: false, core: 'emulatorjs' }).tries).toEqual([
      { builder: 'emulatorjs', path: plain },
    ])
  })

  it('names the published thread core with threads, which we do not build', () => {
    expect(coresFor({ threads: true, core: 'own' })).toEqual({
      file: 'melonds-thread-wasm.data',
      tries: [{ builder: 'emulatorjs', path: '/emulatorjs/data/cores/melonds-thread-wasm.data' }],
    })
  })
})
