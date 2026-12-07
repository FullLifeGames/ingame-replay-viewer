import { readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { GEN5_PATHS } from './gen5-paths.ts'

// Scene: a visitor's Black 2 replay fails at the 42nd line of its log. The page's stop line says
// "log line 42", the number of the "Not shown" list, an editor and the run log (#170). Events and
// blocks hold a line's 0-based index, so a message that writes `line ${…}` itself prints 41; each
// message of src/gen5/ takes its words from logLine or logLines (src/script/lines.ts). Specs,
// fixtures and the specs' helpers (`-testing.ts`) stay out: a visitor never meets their errors.

const CODE = `${GEN5_PATHS.repo}/src/gen5`
const HELPER = /\.test\.ts$|\.fixtures\.ts$|-testing\.ts$/
const OWN_NUMBER = /\blines? \$\{/

/** Each module of src/gen5/ that a visitor's replay runs, relative to src/gen5/. */
const modules = () =>
  readdirSync(CODE, { recursive: true, encoding: 'utf8' }).filter(
    (file) => file.endsWith('.ts') && !HELPER.test(file),
  )

describe('the log lines in the messages of src/gen5/', () => {
  it('come from logLine or logLines, which count from 1', () => {
    const found = modules()
    expect(found).toContain('backend/rules.ts')
    const own = found.flatMap((file) =>
      readFileSync(`${CODE}/${file}`, 'utf8')
        .split('\n')
        .flatMap((text, i) => (OWN_NUMBER.test(text) ? [`${file}:${String(i + 1)}`] : [])),
    )
    expect(own).toEqual([])
  })
})
