import { describe, expect, it } from 'vitest'

import { coreSentence, coresFor, emulatorPaths, OWN_CORE_PATH, UNPACKER_PATH } from './unpacker'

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
  const cores = '/emulatorjs/data/cores/'

  // Scene (#266): the server holds no build of ours.
  it('names our own build first and the published core of our own server after it', () => {
    expect(coresFor({ threads: false, core: 'own', webgl2: true })).toEqual({
      kind: 'plain',
      file: 'melonds-wasm.data',
      tries: [
        { builder: 'own', path: OWN_CORE_PATH },
        { builder: 'emulatorjs', path: plain },
      ],
    })
  })

  it("names the published core alone when the address asks for EmulatorJS's", () => {
    expect(coresFor({ threads: false, core: 'emulatorjs', webgl2: true }).tries).toEqual([
      { builder: 'emulatorjs', path: plain },
    ])
  })

  it('names the published thread core with threads, which we do not build', () => {
    expect(coresFor({ threads: true, core: 'own', webgl2: true })).toEqual({
      kind: 'thread',
      file: 'melonds-thread-wasm.data',
      tries: [{ builder: 'emulatorjs', path: '/emulatorjs/data/cores/melonds-thread-wasm.data' }],
    })
  })

  // Scene (#266): a browser without WebGL 2 runs the legacy core, which we do not build either.
  it.each([
    [false, 'legacy', 'melonds-legacy-wasm.data'],
    [true, 'thread legacy', 'melonds-thread-legacy-wasm.data'],
  ] as const)(
    'names the published legacy core without WebGL 2, threads %s',
    (threads, kind, file) => {
      expect(coresFor({ threads, core: 'own', webgl2: false })).toEqual({
        kind,
        file,
        tries: [{ builder: 'emulatorjs', path: `${cores}${file}` }],
      })
    },
  )
})

describe('coreSentence', () => {
  it('names the core that runs and who built it', () => {
    expect(coreSentence({ kind: 'plain', builder: 'own' }, 'own')).toBe(
      'Black 2 is running on the plain core, our own build.',
    )
    expect(coreSentence({ kind: 'legacy', builder: 'emulatorjs' }, 'own')).toBe(
      "Black 2 is running on the legacy core, EmulatorJS's build.",
    )
    expect(coreSentence({ kind: 'plain', builder: 'emulatorjs' }, 'emulatorjs')).toBe(
      "Black 2 is running on the plain core, EmulatorJS's build.",
    )
  })

  // Scene: the server holds no build of ours, or the connection dropped on it.
  it('says that our own build did not arrive', () => {
    expect(coreSentence({ kind: 'plain', builder: 'emulatorjs' }, 'own')).toBe(
      "Black 2 is running on the plain core, EmulatorJS's build. The page could not get our own.",
    )
  })
})
