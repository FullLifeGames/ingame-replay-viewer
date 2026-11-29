// The census of Gen 5 OU logs against the Gen 5 backend (#141), with no emulator: every replay
// JSON in a folder the reader fetched from Showdown (`<id>.json`, as
// replay.pokemonshowdown.com/<id>.json saves it) is built to its Gen 5 replay on
// build/gen5/bw2.json, and the table of what Black 2 does not play yet goes to stdout as Markdown
// (gen5-census-table.ts). It fetches nothing and keeps no replay; its output names no number of
// pokebw2: counts, ids, days, names and texts alone. A JSON that holds a list, such as a page of
// Showdown's replay search, is no replay: the script names it on stderr and leaves it out. A
// folder with no replay JSON exits 1.
// src/script/ imports without file extensions, as the page's bundler resolves it, so the census
// of one replay (gen5-census-count.ts) loads through Vite's module runner, not with plain Node.
// Usage: node scripts/gen5-census.ts <folder>
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { runnerImport } from 'vite'

import { checkedNumbers } from '../src/gen5/build-files.ts'
import type * as CensusCount from './gen5-census-count.ts'
import { censusMarkdown } from './gen5-census-table.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

async function main(): Promise<void> {
  const folder = process.argv[2]
  if (folder === undefined) throw new Error('Usage: node scripts/gen5-census.ts <folder>')
  const replays = readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .flatMap((name) => {
      const json = JSON.parse(readFileSync(join(folder, name), 'utf8')) as unknown
      if (!Array.isArray(json)) return [json]
      process.stderr.write(`gen5-census: ${name} holds a list, no replay; left out\n`)
      return []
    })
  if (replays.length === 0) throw new Error(`${folder} holds no replay JSON`)
  const json = JSON.parse(readFileSync(GEN5_PATHS.bw2Json, 'utf8')) as unknown
  const numbers = checkedNumbers(json, 'scripts/gen5-census.ts')
  const path = join(GEN5_PATHS.repo, 'scripts', 'gen5-census-count.ts')
  const { module } = await runnerImport<typeof CensusCount>(path, {
    configFile: false,
    logLevel: 'silent',
  })
  const census = replays.map((replay) => module.censusOf(replay, numbers))
  process.stdout.write(censusMarkdown(census))
}

if (import.meta.main) await main()
