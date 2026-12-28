import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import {
  buildFileFor,
  CLIENT_FILES,
  fileFor,
  type FileAnswers,
  inFolder,
  ownCoreFileFor,
  savesFileFor,
  sendFile,
  siteFileFor,
  sitePathOf,
  sourceFileFor,
} from './gen5-files'
import { archiveName, COMPONENTS } from './gen5-manifest'

const ARCHIVE = archiveName(COMPONENTS.melonds.source)

describe('fileFor', () => {
  const page = '/repo/build/gen5/page'
  const site = '/repo/.cache/gen5/emulatorjs/site'
  const saves = '/repo/src/web/gen5/saves'
  const sources = '/repo/.cache/gen5/sources'
  const build = {
    bw2Json: '/repo/build/gen5/bw2.json',
    routineJson: '/repo/build/gen5/routine.json',
  }
  const folders = { built: page, site, saves, sources, ...build }

  it('serves the page folder, with index.html at /', () => {
    expect(fileFor('/', folders)).toBe(`${page}/index.html`)
    expect(fileFor('/?threads=1', folders)).toBe(`${page}/index.html`)
    expect(fileFor('/assets/index-abc.js', folders)).toBe(`${page}/assets/index-abc.js`)
  })

  it('serves /emulatorjs/ from the fetched site', () => {
    expect(fileFor('/emulatorjs/data/loader.js', folders)).toBe(`${site}/data/loader.js`)
    expect(fileFor('/emulatorjs/data/cores/melonds-wasm.data?v=1', folders)).toBe(
      `${site}/data/cores/melonds-wasm.data`,
    )
  })

  it('refuses a path that climbs out of its folder, plain or encoded', () => {
    expect(fileFor('/emulatorjs/../../build/x.nds', folders)).toBeUndefined()
    expect(fileFor('/../.cache/x', folders)).toBeUndefined()
    expect(fileFor('/%2e%2e/%2e%2e/secret', folders)).toBeUndefined()
    expect(fileFor('/emulatorjs/%2e%2e/%2e%2e/page/index.html', folders)).toBeUndefined()
  })

  it('serves /saves/ from the saves folder alone', () => {
    expect(fileFor('/saves/route-20.sav', folders)).toBe(`${saves}/route-20.sav`)
    expect(fileFor('/saves/../index.html', folders)).toBeUndefined()
    expect(fileFor('/saves/%2e%2e/index.html', folders)).toBeUndefined()
  })

  it('serves /source/ from the source archives alone', () => {
    expect(fileFor(`/source/${ARCHIVE}`, folders)).toBe(`${sources}/${ARCHIVE}`)
    expect(fileFor('/source/index.html', folders)).toBeUndefined()
  })

  // Scene: the review's probe saw both refused; the spec holds it (review, missing tests).
  it('refuses an upper-case variant of a served path and a double slash after the prefix', () => {
    for (const url of [
      '/EMULATORJS/data/loader.js',
      '/emulatorjs/DATA/loader.js',
      '/emulatorjs/data/LOADER.JS',
      '/emulatorjs//data/loader.js',
      '/emulatorjs//data/version.json',
    ]) {
      expect(siteFileFor(url, site), url).toBeUndefined()
      expect(fileFor(url, folders)?.startsWith(site) ?? false, url).toBe(false)
    }
  })

  // Scene: the page fetches the two build files from outside the built folder (#111).
  it('serves /gen5-build/ from the two build files before the built folder', () => {
    expect(fileFor('/gen5-build/bw2.json', folders)).toBe(build.bw2Json)
    expect(fileFor('/gen5-build/routine.json?v=1', folders)).toBe(build.routineJson)
    expect(fileFor('/gen5-build/index.html', folders)).toBeUndefined()
  })

  // The build put it there, beside the licences page that describes it.
  it('serves /gen5-core/ from our own core in the built page alone', () => {
    expect(fileFor('/gen5-core/melonds-wasm.data', folders)).toBe(
      `${page}/gen5-core/melonds-wasm.data`,
    )
    expect(fileFor('/gen5-core/index.html', folders)).toBeUndefined()
  })

  it('refuses a malformed escape and a NUL byte', () => {
    expect(fileFor('/%E0%A4%A', folders)).toBeUndefined()
    expect(fileFor('/index.html%00.js', folders)).toBeUndefined()
  })
})

// Scene: a path the manifest does not list (scripts/gen5-manifest.ts).
describe('siteFileFor', () => {
  const site = '/repo/.cache/gen5/emulatorjs/site'

  it('maps a path the manifest serves, with or without a query', () => {
    expect(siteFileFor('/emulatorjs/data/loader.js', site)).toBe(`${site}/data/loader.js`)
    expect(siteFileFor('/emulatorjs/data/cores/melonds-wasm.data?v=1', site)).toBe(
      `${site}/data/cores/melonds-wasm.data`,
    )
  })

  it('refuses a file of the site that the manifest does not list, and one it lists as absent', () => {
    for (const inside of [
      'data/version.json',
      'index.html',
      'package.json',
      'data/compression/extractzip.js',
      'data/compression/extract7z.js',
      'data/emulator.min.js',
      '',
    ])
      expect(siteFileFor(`/emulatorjs/${inside}`, site), inside).toBeUndefined()
  })
})

describe('sitePathOf', () => {
  it('gives the normalized path inside the site', () => {
    expect(sitePathOf('/emulatorjs/data//src/./emulator.js?x')).toBe('data/src/emulator.js')
    expect(sitePathOf('/emulatorjs/')).toBe('')
  })

  it('gives nothing for a path outside the site or one that climbs out', () => {
    expect(sitePathOf('/saves/route-20.sav')).toBeUndefined()
    expect(sitePathOf('/emulatorjs/../index.html')).toBeUndefined()
    expect(sitePathOf('/emulatorjs/%E0%A4%A')).toBeUndefined()
  })
})

describe('savesFileFor', () => {
  const saves = '/repo/src/web/gen5/saves'

  it('answers a save by its name, with or without a query', () => {
    expect(savesFileFor('/saves/route-20.sav', saves)).toBe(`${saves}/route-20.sav`)
    expect(savesFileFor('/saves/town.sav?v=1', saves)).toBe(`${saves}/town.sav`)
  })

  it('answers no other path', () => {
    expect(savesFileFor('/emulatorjs/data/loader.js', saves)).toBeUndefined()
    expect(savesFileFor('/savesx/route-20.sav', saves)).toBeUndefined()
    expect(savesFileFor('/saves/route-20.nds', saves)).toBeUndefined()
    expect(savesFileFor('/saves/route-20', saves)).toBeUndefined()
  })

  it('refuses a path that climbs out or enters a folder, plain or encoded', () => {
    expect(savesFileFor('/saves/../../build/gen5/saves/town.sav', saves)).toBeUndefined()
    expect(savesFileFor('/saves/%2e%2e/%2e%2e/build/gen5/saves/town.sav', saves)).toBeUndefined()
    expect(savesFileFor('/saves/..%2fx.sav', saves)).toBeUndefined()
    expect(savesFileFor('/saves/a/b.sav', saves)).toBeUndefined()
    expect(savesFileFor('/saves/%E0%A4%A.sav', saves)).toBeUndefined()
  })
})

// Scene: /source/ answers the manifest's archive names alone (scripts/gen5-manifest.ts).
describe('sourceFileFor', () => {
  const sources = '/repo/.cache/gen5/sources'

  it('maps an archive the manifest names into the sources folder, with or without a query', () => {
    expect(sourceFileFor(`/source/${ARCHIVE}`, sources)).toBe(`${sources}/${ARCHIVE}`)
    expect(sourceFileFor(`/source/${ARCHIVE}?x=1`, sources)).toBe(`${sources}/${ARCHIVE}`)
  })

  it('refuses another name, a part file, a climb, a sub-folder and the bare repositories', () => {
    for (const url of [
      '/source/other.tar.gz',
      `/source/${ARCHIVE}.part`,
      `/source/../${ARCHIVE}`,
      `/source/%2e%2e/emulatorjs/site/data/loader.js`,
      `/source/sub/${ARCHIVE}`,
      '/source/git/melonds.git/HEAD',
      '/source/',
      `/sources/${ARCHIVE}`,
      `/emulatorjs/${ARCHIVE}`,
    ])
      expect(sourceFileFor(url, sources), url).toBeUndefined()
  })
})

// Scene: the page asks for the numbers and the routine that the build machine makes; the server
// answers those two files and nothing else under the prefix (#111).
describe('buildFileFor', () => {
  const folders = {
    bw2Json: '/repo/build/gen5/bw2.json',
    routineJson: '/repo/build/gen5/routine.json',
  }

  it('maps both names to their files, with or without a query', () => {
    expect(buildFileFor('/gen5-build/bw2.json', folders)).toBe(folders.bw2Json)
    expect(buildFileFor('/gen5-build/bw2.json?v=1', folders)).toBe(folders.bw2Json)
    expect(buildFileFor('/gen5-build/routine.json', folders)).toBe(folders.routineJson)
    expect(buildFileFor('/gen5-build/routine.json?v=1', folders)).toBe(folders.routineJson)
  })

  it('refuses the bare prefix, another name, a climb, another case and a double slash', () => {
    for (const url of [
      '/gen5-build/',
      '/gen5-build/other.json',
      '/gen5-build/../bw2.json',
      '/gen5-build/%2e%2e/bw2.json',
      '/gen5-build/%2E%2E%2Fbw2.json',
      '/gen5-build/sub/bw2.json',
      '/GEN5-BUILD/bw2.json',
      '/gen5-build/BW2.JSON',
      '/gen5-build//bw2.json',
      '/bw2.json',
      '/gen5-build/%E0%A4%A',
    ])
      expect(buildFileFor(url, folders), url).toBeUndefined()
  })
})

// Scene (#266): the page asks for our own build of the core.
describe('ownCoreFileFor', () => {
  const ownCore = '/repo/build/gen5/core/melonds-wasm.data'

  it('answers the one path, with or without a query', () => {
    expect(ownCoreFileFor('/gen5-core/melonds-wasm.data', ownCore)).toBe(ownCore)
    expect(ownCoreFileFor('/gen5-core/melonds-wasm.data?v=1', ownCore)).toBe(ownCore)
  })

  it('refuses the checkouts, the builds beside it, a climb and another case', () => {
    for (const url of [
      '/gen5-core/',
      '/gen5-core/src/melonds/Makefile',
      '/gen5-core/stock/melonds-wasm.data',
      '/gen5-core/../melonds-wasm.data',
      '/gen5-core/sub/%2e%2e/melonds-wasm.data',
      '/GEN5-CORE/melonds-wasm.data',
      '/gen5-core/%E0%A4%A',
    ])
      expect(ownCoreFileFor(url, ownCore), url).toBeUndefined()
  })
})

describe('sendFile', () => {
  const folder = mkdtempSync(join(tmpdir(), 'gen5-files-'))
  afterAll(() => {
    rmSync(folder, { recursive: true, force: true })
  })
  writeFileSync(join(folder, 'font.woff2'), 'FONT')

  /** The status and headers sendFile gives `name` in `folder`, with `answers` or without. */
  async function answerOf(name: string, answers?: FileAnswers) {
    const server = createServer((_req, res) => {
      sendFile(res, join(folder, name), `/${name}`, answers)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const { port } = server.address() as AddressInfo
      const response = await fetch(`http://127.0.0.1:${String(port)}/`)
      return { status: response.status, headers: response.headers, body: await response.text() }
    } finally {
      server.close()
    }
  }

  it("keeps the Gen 5 page's isolation and types", async () => {
    const font = await answerOf('font.woff2')
    expect(font.status).toBe(200)
    expect(font.headers.get('cross-origin-embedder-policy')).toBe('require-corp')
    expect(font.headers.get('cross-origin-opener-policy')).toBe('same-origin')
    expect(font.headers.get('content-type')).toBe('application/octet-stream')
    const missing = await answerOf('none.js')
    expect(missing.status).toBe(404)
    expect(missing.headers.get('cross-origin-embedder-policy')).toBe('require-corp')
    expect(missing.body).toBe('gen5: no /none.js')
  })

  it('names the script that makes our own core when it is missing', async () => {
    const missing = await answerOf('gen5-core/melonds-wasm.data')
    expect(missing.status).toBe(404)
    expect(missing.body).toBe(
      'gen5: no /gen5-core/melonds-wasm.data; node scripts/gen5-core-build.ts makes it',
    )
  })

  it("answers the client's files with their types and without isolation", async () => {
    const font = await answerOf('font.woff2', CLIENT_FILES)
    expect(font.status).toBe(200)
    expect(font.body).toBe('FONT')
    expect(font.headers.get('content-type')).toBe('font/woff2')
    expect(font.headers.get('cache-control')).toBe('no-store')
    expect(font.headers.has('cross-origin-embedder-policy')).toBe(false)
    const missing = await answerOf('none.js', CLIENT_FILES)
    expect(missing.status).toBe(404)
    expect(missing.headers.has('cross-origin-opener-policy')).toBe(false)
    expect(missing.body).toBe('live-client: no /none.js')
  })
})

// Scene: a link inside a served folder points out of it, and one copy of the repository reaches its
// fetched folders through a link as a whole (#230).
describe('inFolder and links', () => {
  const parent = mkdtempSync(join(tmpdir(), 'gen5-files-'))
  const assets = join(parent, 'page', 'assets')
  mkdirSync(join(assets, 'deep'), { recursive: true })
  writeFileSync(join(parent, 'secret.txt'), 'secret')
  writeFileSync(join(assets, 'deep', 'index.js'), 'ours')
  symlinkSync('../../secret.txt', join(assets, 'leak.txt'))
  symlinkSync('../..', join(assets, 'up'))
  symlinkSync('deep/index.js', join(assets, 'alias.js'))
  symlinkSync(join(parent, 'page'), join(parent, 'linked'))
  afterAll(() => {
    rmSync(parent, { recursive: true })
  })

  it('answers no file whose real path leaves the folder', () => {
    expect(inFolder(assets, 'leak.txt')).toBeUndefined()
    expect(inFolder(assets, 'up/secret.txt')).toBeUndefined()
  })

  it('answers a link that stays inside, and a folder that is a link as a whole', () => {
    expect(inFolder(assets, 'alias.js')).toBe(join(assets, 'alias.js'))
    const linked = join(parent, 'linked', 'assets')
    expect(inFolder(linked, 'deep/index.js')).toBe(join(linked, 'deep', 'index.js'))
  })

  it('names a file that does not exist, which sendFile answers with a 404', () => {
    expect(inFolder(assets, 'none.js')).toBe(join(assets, 'none.js'))
  })
})
