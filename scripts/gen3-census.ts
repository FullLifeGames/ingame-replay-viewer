// The census of fetched logs against the Gen 3 battle script and stream (#171), with no emulator:
// every replay JSON in a folder the reader fetched from Showdown (`<id>.json`, as
// replay.pokemonshowdown.com/<id>.json saves it) is built to its stream, and the table of what the
// game does not show goes to stdout as Markdown (gen3-census-table.ts). It fetches nothing and
// keeps no replay; its output holds counts, line kinds, format names and days, no player,
// nickname or replay id. A JSON that holds a list, such as a page of Showdown's replay search, is
// no replay: the script counts it on stderr and leaves it out. A folder with no replay JSON
// exits 1.
// src/script/ imports without file extensions, as the page's bundler resolves it, so the census
// of one replay (gen3-census-count.ts) loads through Vite's module runner, not with plain Node.
// Usage: node scripts/gen3-census.ts <folder>
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { runnerImport } from 'vite'

import type * as CensusCount from './gen3-census-count.ts'
import { censusMarkdown } from './gen3-census-table.ts'

/** The replay JSONs in `folder`, by file name; a JSON that holds a list is left out. */
export function replaysIn(folder: string): unknown[] {
  const jsons = readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => JSON.parse(readFileSync(join(folder, name), 'utf8')) as unknown)
  const replays = jsons.filter((json) => !Array.isArray(json))
  const lists = jsons.length - replays.length
  if (lists > 0) process.stderr.write(`gen3-census: ${String(lists)} files hold a list; left out\n`)
  return replays
}

async function main(): Promise<void> {
  const folder = process.argv[2]
  if (folder === undefined) throw new Error('Usage: node scripts/gen3-census.ts <folder>')
  const replays = replaysIn(folder)
  if (replays.length === 0) throw new Error('the folder holds no replay JSON')
  const path = join(import.meta.dirname, 'gen3-census-count.ts')
  const { module } = await runnerImport<typeof CensusCount>(path, {
    configFile: false,
    logLevel: 'silent',
  })
  process.stdout.write(censusMarkdown(replays.map((replay) => module.censusOf(replay))))
}

if (import.meta.main) await main()
