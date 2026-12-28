import { describe, expect, it } from 'vitest'

import { emulatorPaths, OWN_CORE_PATH, UNPACKER_PATH } from './unpacker'

// Scene: EmulatorJS looks up EJS_paths by a file's last path segment (emulator.js, downloadFile).
describe('emulatorPaths', () => {
  const lookUp = (dataPath: string, file: string) =>
    emulatorPaths('own')[`${dataPath}${file}`.split('/').pop() ?? '']

  it("resolves EmulatorJS's 7z unpacker to the page's own worker script", () => {
    expect(lookUp('/emulatorjs/data/', 'compression/extract7z.js')).toBe(UNPACKER_PATH)
    expect(UNPACKER_PATH).toMatch(/^\/[a-z0-9-]+\.js$/)
  })

  it('leaves every other file of EmulatorJS where it is', () => {
    for (const file of ['loader.js', 'src/emulator.js', 'compression/extractzip.js'])
      expect(lookUp('/emulatorjs/data/', file)).toBeUndefined()
  })

  // Scene (#266): the page runs our own build of the core; the thread and the WebGL 1 cores stay
  // EmulatorJS's.
  it('sends the plain core to our own build, and no other core', () => {
    expect(lookUp('/emulatorjs/data/', 'cores/melonds-wasm.data')).toBe(OWN_CORE_PATH)
    expect(lookUp('/emulatorjs/data/', 'cores/melonds-thread-wasm.data')).toBeUndefined()
    expect(lookUp('/emulatorjs/data/', 'cores/melonds-legacy-wasm.data')).toBeUndefined()
  })

  it("leaves every core where it is when the address asks for EmulatorJS's", () => {
    expect(emulatorPaths('emulatorjs')).toEqual({ 'extract7z.js': UNPACKER_PATH })
  })
})
