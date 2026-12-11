// The count of newer content in Gen 6 to 9 logs (#169, borrowed slots), with no emulator: every
// replay JSON in a folder the reader fetched from Showdown (`<id>.json`, as
// replay.pokemonshowdown.com/<id>.json saves it) is read for the species, moves, abilities, items
// and mechanics that Gen 5 lacks (gen5-newer-count.ts), and the table goes to stdout as Markdown
// (gen5-newer-table.ts). It fetches nothing and keeps no replay; its output names no number of
// pokebw2: ids, days, @pkmn's names and counts alone. A JSON that holds a list, such as a page of
// Showdown's replay search, is no replay: the script names it on stderr and leaves it out. A
// folder with no replay JSON exits 1.
// src/script/ imports without file extensions, as the page's bundler resolves it, so the count of
// one replay loads through Vite's module runner, not with plain Node.
// Usage: node scripts/gen5-newer.ts <folder>
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { runnerImport } from 'vite'

import { checkedNumbers } from '../src/gen5/build-files.ts'
import type * as NewerCount from './gen5-newer-count.ts'
import { newerMarkdown } from './gen5-newer-table.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

async function main(): Promise<void> {
  const folder = process.argv[2]
  if (folder === undefined) throw new Error('Usage: node scripts/gen5-newer.ts <folder>')
  const replays = readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .flatMap((name) => {
      const json = JSON.parse(readFileSync(join(folder, name), 'utf8')) as unknown
      if (!Array.isArray(json)) return [json]
      process.stderr.write(`gen5-newer: ${name} holds a list, no replay; left out\n`)
      return []
    })
  if (replays.length === 0) throw new Error(`${folder} holds no replay JSON`)
  const json = JSON.parse(readFileSync(GEN5_PATHS.bw2Json, 'utf8')) as unknown
  const numbers = checkedNumbers(json, 'scripts/gen5-newer.ts')
  const path = join(GEN5_PATHS.repo, 'scripts', 'gen5-newer-count.ts')
  const { module } = await runnerImport<typeof NewerCount>(path, {
    configFile: false,
    logLevel: 'silent',
  })
  process.stdout.write(newerMarkdown(replays.map((replay) => module.newerOf(replay, numbers))))
}

if (import.meta.main) await main()
