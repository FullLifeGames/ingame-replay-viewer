// The built Gen 5 spike page for the user's own speed check (#72). Vite's dev client reloads a
// page whose websocket dropped, and a phone's file picker backgrounds the browser long enough for
// that, so the page forgot the dump. This builds src/web/gen5/ into build/gen5/page/ and serves
// it with Node's own server: no websocket, no dev client, every answer cross-origin isolated and
// uncached, /emulatorjs/* from the fetched packages as far as scripts/gen5-manifest.ts serves
// them, /source/* the archives it names, /gen5-build/* the two files of build/gen5/ that the page
// reads (#111), and /licences.html, which the build writes from the pinned sources (#79). It binds
// to 127.0.0.1 unless --host.
// With --live it also serves live play's routes first (scripts/live-serve.ts, #178).
// Usage: node scripts/gen5-serve.ts --built [--host] [--port N] [--live] [--also <origin>]
//          [--also-client <origin>]
import { writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { build } from 'vite'

import { UNPACKER_ENTRY, UNPACKER_SCRIPT } from '../src/gen5/unpacker.ts'
import { fileFor, ISOLATION, sendFile, type ServedFolders } from './gen5-files.ts'
import { readLicencesInput, writeLicencesPage } from './gen5-licences-read.ts'
import { placeOwnCore } from './gen5-own-core.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { checkedOrigin } from './live-addon.ts'

/** The built page's port; the dev server for the shot script keeps 5183. */
export const BUILT_PORT = 5184

export interface BuiltServerOptions {
  /** Listen on every interface, for the user's devices; else loopback only. */
  host: boolean
  port: number
  /** Live play beside the page (#178): the live routes, the stand-in, Showdown and its player. */
  live?: boolean
  /** Other addresses of the live server for the add-on, as origins (`--also`, repeatable). */
  also?: string[]
  /** Further addresses of Showdown's own client for the add-on (`--also-client`, repeatable). */
  alsoClient?: string[]
}

/** Answers a request it knows and says so; scripts/live-serve.ts makes them for live play. */
export type LiveRoutes = (req: IncomingMessage, res: ServerResponse) => boolean

/** `value` when it is an origin of a plain host (http or https, no path); else it throws. */
function originOf(option: string, value: string): string {
  try {
    return checkedOrigin(value)
  } catch {
    throw new RangeError(
      `gen5-built: ${option} takes an origin such as https://name.example, and "${value}" is none`,
    )
  }
}

export function builtServerOptions(argv: readonly string[]): BuiltServerOptions {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      built: { type: 'boolean', default: false },
      host: { type: 'boolean', default: false },
      live: { type: 'boolean', default: false },
      also: { type: 'string', multiple: true, default: [] },
      'also-client': { type: 'string', multiple: true, default: [] },
      port: { type: 'string', default: String(BUILT_PORT) },
    },
  })
  const port = Number(values.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError(`gen5-built: "${values.port}" is no port`)
  }
  return {
    host: values.host,
    port,
    live: values.live,
    ...furtherAddresses(values.live, values.also, values['also-client']),
  }
}

/** The further addresses of `--also` and `--also-client`, each checked; they need `--live`. */
function furtherAddresses(live: boolean, also: string[], alsoClient: string[]) {
  const read = (option: string, values: string[]) => {
    const origins = values.map((value) => originOf(option, value))
    if (origins.length > 0 && !live) throw new RangeError(`gen5-built: ${option} needs --live`)
    return origins.length > 0 ? origins : undefined
  }
  const [own, client] = [read('--also', also), read('--also-client', alsoClient)]
  return {
    ...(own === undefined ? {} : { also: own }),
    ...(client === undefined ? {} : { alsoClient: client }),
  }
}

/** The page's unpacker worker (src/web/gen5/extract7z.ts) bundled into one classic script, an
 * IIFE with no import or export: EmulatorJS starts it from a Blob URL, where a module could not
 * load its imports. The dev server answers it from here, the build writes it beside the page. */
export async function bundleUnpacker(): Promise<string> {
  const result = await build({
    configFile: false,
    root: GEN5_PATHS.page,
    cacheDir: join(GEN5_PATHS.runs, '..', 'vite-cache'),
    logLevel: 'warn',
    publicDir: false,
    build: {
      write: false,
      emptyOutDir: false,
      lib: {
        entry: join(GEN5_PATHS.page, UNPACKER_ENTRY),
        formats: ['iife'],
        name: 'gen5Unpacker',
        fileName: () => UNPACKER_SCRIPT,
      },
    },
  })
  const outputs = Array.isArray(result) ? result : 'output' in result ? [result] : []
  const chunks = outputs.flatMap((each) => each.output).filter((file) => file.type === 'chunk')
  if (chunks.length !== 1 || chunks[0] === undefined) {
    throw new Error(
      `gen5-built: the unpacker bundled into ${String(chunks.length)} scripts, not one`,
    )
  }
  return chunks[0].code
}

/** Writes the unpacker's script into `dir` as UNPACKER_SCRIPT. */
export async function writeUnpackerScript(dir: string): Promise<void> {
  writeFileSync(join(dir, UNPACKER_SCRIPT), await bundleUnpacker())
}

/** Builds the page into GEN5_PATHS.built with Vite's build and none of the repository's config,
 * writes the unpacker's script and our own core beside it, then the licences page from the pinned
 * sources (scripts/gen5-licences-read.ts); without them it stops. */
export async function buildGen5Page(): Promise<void> {
  const licences = readLicencesInput(GEN5_PATHS.sources)
  await build({
    configFile: false,
    root: GEN5_PATHS.page,
    cacheDir: join(GEN5_PATHS.runs, '..', 'vite-cache'),
    logLevel: 'warn',
    build: { outDir: GEN5_PATHS.built, emptyOutDir: true },
  })
  await writeUnpackerScript(GEN5_PATHS.built)
  placeOwnCore(GEN5_PATHS.built)
  writeLicencesPage(GEN5_PATHS.built, licences)
}

/** Serves the built page from `folders`, after the live routes when there are any; resolves once
 * it listens. Without them /live/ falls to the built page, which holds no such folder. */
export function startBuiltServer(
  options: BuiltServerOptions,
  folders: ServedFolders = GEN5_PATHS,
  live?: LiveRoutes,
): Promise<Server> {
  const server = createServer((req, res) => {
    const url = req.url ?? '/'
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { ...ISOLATION, Allow: 'GET, HEAD' })
      res.end()
      return
    }
    if (live?.(req, res) === true) return
    sendFile(res, fileFor(url, folders), url)
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(options.port, options.host ? undefined : '127.0.0.1', () => {
      resolve(server)
    })
  })
}
