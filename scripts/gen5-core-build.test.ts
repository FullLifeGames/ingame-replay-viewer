import { describe, expect, it } from 'vitest'

import {
  checkoutFault,
  coreJson,
  jobOf,
  packFault,
  SOURCES_BUILT,
  toolsFault,
} from './gen5-core-build'
import {
  addedFlags,
  BUILDS,
  type CoreBuild,
  coreMake,
  frontMake,
  PACKED,
  packSteps,
} from './gen5-core-flags'
import { MELONDS_SOURCE, RETROARCH_SOURCE } from './gen5-pins'
import { STAMP_FILE } from './gen5-own-core'
import { GEN5_PATHS } from './gen5-paths'

const EMCC = '/tools/emcc'
const linkOf = (build: CoreBuild) => frontMake(build, EMCC).find((arg) => arg.startsWith('LD='))

describe('checkoutFault', () => {
  const at = (head: string, changed = '') => checkoutFault(MELONDS_SOURCE, head, changed)

  it('passes a checkout at its pin with no change', () => {
    expect(at(MELONDS_SOURCE.commit)).toBeUndefined()
  })

  // Scene: a checkout left at another commit, or one with a source file patched by hand.
  it('names the source that stands elsewhere or holds a change', () => {
    expect(at(RETROARCH_SOURCE.commit)).toMatch(/^melonds: .*not the pinned 18a057d/)
    expect(at(MELONDS_SOURCE.commit, ' M Makefile')).toMatch(/^melonds: .*changed.*Makefile/)
  })
})

describe('toolsFault', () => {
  it('takes the pinned archive alone', () => {
    expect(toolsFault('00')).toMatch(/^emscripten 4\.0\.8: .*00, not the pinned/)
  })
})

describe('the command lines', () => {
  const front = [
    'HAVE_CHD=1',
    'HAVE_THREADS=0',
    'PTHREAD_POOL_SIZE=0',
    'ASYNC=1',
    'HAVE_OPENGLES3=1',
    'STACK_SIZE=4194304',
    'INITIAL_HEAP=134217728',
    'TARGET=melonds_libretro.js',
  ]

  it("builds the stock core with EmulatorJS's own arguments", () => {
    expect(coreMake(BUILDS.stock, EMCC)).toEqual([
      'make',
      '-j4',
      '-f',
      'Makefile',
      'platform=emscripten',
    ])
    expect(frontMake(BUILDS.stock, EMCC)).toEqual([
      'make',
      '-j4',
      '-f',
      'Makefile.emulatorjs',
      ...front,
      `LD=${EMCC} --emit-symbol-map`,
    ])
  })

  it('leaves the hot functions out of Asyncify in the second build', () => {
    expect(coreMake(BUILDS.hot, EMCC)).toEqual(coreMake(BUILDS.stock, EMCC))
    expect(frontMake(BUILDS.hot, EMCC)).toEqual(expect.arrayContaining(front))
    expect(linkOf(BUILDS.hot)).toBe(
      `LD=${EMCC} --emit-symbol-map -sASYNCIFY_REMOVE=@${GEN5_PATHS.core}/hot/names.json`,
    )
  })

  it('keeps Asyncify to the wait for the sound in the third build', () => {
    expect(coreMake(BUILDS.wait, EMCC)).toEqual(coreMake(BUILDS.stock, EMCC))
    expect(linkOf(BUILDS.wait)).toBe(
      `LD=${EMCC} --emit-symbol-map -sASYNCIFY_IGNORE_INDIRECT=1 -sASYNCIFY_ADD=@${GEN5_PATHS.core}/wait/names.json`,
    )
  })

  it('compiles melonDS for link-time optimisation in the fourth build, and links with it', () => {
    expect(coreMake(BUILDS.lto, EMCC)).toEqual([
      ...coreMake(BUILDS.stock, EMCC),
      'CC=/tools/emcc -flto',
      'CXX=/tools/em++ -flto',
    ])
    expect(frontMake(BUILDS.lto, EMCC)).toContain('LTO=1')
    expect(frontMake(BUILDS.wait, EMCC)).not.toContain('LTO=1')
    expect(linkOf(BUILDS.lto)).toBe(linkOf(BUILDS.wait)?.replace('/wait/', '/lto/'))
  })

  // Scene (#266): the licences page prints them, so they hold no path of the build machine.
  it('states what each build adds to those arguments, the lists by their names', () => {
    expect(addedFlags(BUILDS.stock)).toEqual(['--emit-symbol-map'])
    expect(addedFlags(BUILDS.wait)).toEqual([
      '--emit-symbol-map',
      '-sASYNCIFY_IGNORE_INDIRECT=1',
      `-sASYNCIFY_ADD=${BUILDS.wait.names.list.join(',')}`,
    ])
    expect(addedFlags(BUILDS.lto)).toEqual([...addedFlags(BUILDS.wait), '-flto', 'LTO=1'])
    const all = Object.values(BUILDS).flatMap(addedFlags).join(' ')
    expect(all).not.toContain(GEN5_PATHS.repo)
  })

  it('runs at most four jobs in every build', () => {
    for (const build of Object.values(BUILDS)) {
      expect(coreMake(build, EMCC)).toContain('-j4')
      expect(frontMake(build, EMCC)).toContain('-j4')
    }
  })
})

describe('jobOf', () => {
  // Scene: the server's 404 names the script without an argument.
  it('builds and serves the fast core when the command names nothing', () => {
    expect(jobOf([])).toEqual({ builds: [BUILDS.wait], served: BUILDS.wait })
  })

  it('builds what the command names and serves what --serve names, or refuses the name', () => {
    expect(jobOf(['stock', 'lto'])).toEqual({ builds: [BUILDS.stock, BUILDS.lto] })
    expect(jobOf(['--serve', 'lto'])).toEqual({ builds: [], served: BUILDS.lto })
    expect(() => jobOf(['other'])).toThrow('no build other')
  })
})

describe('where a build writes', () => {
  it('stays in its own folder under build/, outside the fetched site and the sources', () => {
    expect(GEN5_PATHS.core.startsWith(`${GEN5_PATHS.repo}/build/`)).toBe(true)
    expect(GEN5_PATHS.ownCore.startsWith(`${GEN5_PATHS.core}/`)).toBe(true)
    for (const build of Object.values(BUILDS)) {
      const text = packSteps(build).flat().join(' ')
      expect(text).toContain(`${GEN5_PATHS.core}/${build.id}/`)
      expect(text).not.toContain(GEN5_PATHS.emulatorjs)
    }
  })
})

describe('the pack', () => {
  it("adds the core first, then the texts, as EmulatorJS's scripts do", () => {
    const [core, texts] = packSteps(BUILDS.stock)
    expect(core?.slice(0, 2)).toEqual(['a', '-t7z'])
    expect([...(core ?? []), ...(texts ?? [])].map((path) => path.split('/').pop())).toEqual(
      expect.arrayContaining([...PACKED]),
    )
  })

  it("adds the build's stamp to the files the servers send", () => {
    expect(PACKED).toContain(STAMP_FILE)
  })

  const files = PACKED.map((name) => ({ name, bytes: new Uint8Array(1), directory: false }))

  it('passes with every file and names one that is missing or empty', () => {
    expect(packFault(files)).toBeUndefined()
    expect(packFault(files.slice(1))).toContain(PACKED[0])
    expect(packFault([{ name: PACKED[0], bytes: new Uint8Array(0), directory: false }])).toContain(
      PACKED[0],
    )
  })
})

describe('coreJson', () => {
  const cores = '[{"name":"other"},{"name":"melonds","extensions":[ "nds" ]}]'

  it('takes the entry of melonDS in one line', () => {
    expect(coreJson(cores)).toBe('{"name":"melonds","extensions":["nds"]}')
    expect(() => coreJson('[]')).toThrow('melonds')
  })
})

describe('SOURCES_BUILT', () => {
  it('compiles the two sources the licences page names', () => {
    expect(SOURCES_BUILT).toEqual([MELONDS_SOURCE, RETROARCH_SOURCE])
  })
})
